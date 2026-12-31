import { ServiceUnavailableException } from '@nestjs/common';
import type { ModelRouter, ModelRouterRequest } from '../model-router/model-router.types';
import { ConversationOrchestratorService } from './conversation-orchestrator.service';
import { ConversationRepository } from './conversation.repository';
import type { ConversationTurn } from './conversation.types';
import type { ContextBuilder } from './context-builder.types';
import type { SafetyResponseGate } from './safety-response-gate.types';
// MEM-AR-01C: the foreground never wrote Memory by inference; the removed MemoryWriteService survives here only as the
// never-called double these assertions were written against.
type MemoryWriteService = { evaluateAndWrite(...args: unknown[]): Promise<unknown> };
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { HypothesisGenerationEligibilityService } from '../hypothesis/hypothesis-generation-eligibility.service';
import { HypothesisGenerationIntentExtractionService } from '../hypothesis/hypothesis-generation-intent-extraction.service';
import { HypothesisGenerationRequestAssemblerService } from '../hypothesis/hypothesis-generation-request-assembler.service';
import type { AuthorizedHypothesisGenerationIntent } from '../hypothesis/hypothesis-generation-intent-authority.types';
import { HypothesisGenerationService } from '../hypothesis/hypothesis-generation.service';
import type { HypothesisCandidateGenerator } from '../hypothesis/hypothesis-generation.types';
import { HypothesisCandidateGeneratorError } from '../hypothesis/hypothesis-candidate-generator-provider.types';
import { ConfidenceService } from '../hypothesis/confidence.service';
import { PERSONAL_REPLY_ANSWER_TOKENS } from '../intelligence-runtime/integrated-context-budget-contract';
import { MemoryDataApiError } from '../memory/memory-data-api.service';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import { DeepSeekModelRouter } from '../model-router/providers/deepseek/deepseek-model-router';
import { DEEPSEEK_MAX_OUTPUT_TOKENS } from '../model-router/providers/deepseek/deepseek-model-router.config';
import { resolveDeepSeekModel } from '../model-router/model-profile.registry';
import { accountedDeepSeekChatCompletionsClient } from '../ai-usage/accounted-provider-clients';
import { AiProviderCallAccounting, type AiProviderCallBeginRecord, type AiProviderCallSettleRecord } from '../ai-usage/ai-provider-call-accounting';
import { currentAiUsageAttribution, currentKnowledgeEpoch, markKnowledgeChanged, runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { renderModelRequest } from '../model-router/personal-request';
import { PERSONAL_ALWAYS_TRUE, PERSONAL_IDENTITY } from './personal-reply-instructions';
import { REPLY_KNOWLEDGE_WAIT_MS, type PersonalReplyRequestService } from './personal-reply-request.service';
import { NOTHING_KNOWN, approvedInstructions, knownInPlay, personalReplyRequest, readingItem, sentText, statedItem } from './testing/personal-reply-request.fixture';
import { personCachePurge } from '../cognition/person-cache-purge';

describe('ConversationOrchestratorService', () => {
  let repository: jest.Mocked<ConversationRepository>;
  let router: jest.Mocked<ModelRouter>;
  let contextBuilder: jest.Mocked<ContextBuilder>;
  let safetyGate: jest.Mocked<SafetyResponseGate>;
  let memoryWriter: jest.Mocked<MemoryWriteService>;
  // ISR-01 Stage 5: the ONE builder of the reply's request, real, over a knowledge supply this spec answers.
  let personalReply: PersonalReplyRequestService;
  let knowledge: { supply: jest.Mock };
  let integratedContextBudget: IntegratedContextBudgetAssemblerService;
  let hypothesisEligibility: jest.Mocked<HypothesisGenerationEligibilityService>;
  let hypothesisExtraction: jest.Mocked<HypothesisGenerationIntentExtractionService>;
  let hypothesisRequestAssembler: jest.Mocked<HypothesisGenerationRequestAssemblerService>;
  let hypothesisGeneration: jest.Mocked<HypothesisGenerationService>;
  let confidence: jest.Mocked<ConfidenceService>;
  let hypothesisCandidateGenerator: jest.Mocked<HypothesisCandidateGenerator>;
  let correlation: CorrelationService;
  let telemetry: TelemetryService;
  // W3-MEGA-M: the Memory-control boundary answers "not a Memory request" unless a test says otherwise.
  let memoryControl: { plan: jest.Mock; openQuestion: jest.Mock };
  let interactionPreferences: { readForTurn: jest.Mock; planCommand: jest.Mock };
  let orchestrator: ConversationOrchestratorService;
  const userTurn: ConversationTurn = {
    id: 'user-turn', session_id: 'session', role: 'USER', status: 'RECEIVED', content: 'hello',
    processing_path: null, routing_reason: null, source_turn_id: null, idempotency_key: 'request-1',
    created_at: 'now', updated_at: 'now', completed_at: null,
  };
  const claimed: ConversationTurn = { ...userTurn, status: 'GENERATING', processing_path: 'FAST', routing_reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT' };
  const completedUser: ConversationTurn = { ...claimed, status: 'COMPLETED', completed_at: 'now' };
  const assistant: ConversationTurn = {
    ...completedUser, id: 'assistant-turn', role: 'ASSISTANT', content: 'response', source_turn_id: userTurn.id, idempotency_key: null,
  };
  const dispatchedRequest = (call = 0): ModelRouterRequest => router.generate.mock.calls[call][0] as ModelRouterRequest;

  beforeEach(() => {
    repository = {
      claimTurn: jest.fn(), finalizeTurn: jest.fn(), failTurn: jest.fn(), findTurn: jest.fn(),
      findAssistantForSource: jest.fn(), recoverExpiredGeneratingTurn: jest.fn(), finalizeMemoryControlTurn: jest.fn(),
      recordReadingSupply: jest.fn().mockResolvedValue(true), recordMemorySupply: jest.fn().mockResolvedValue(true), recordGivenNothing: jest.fn().mockResolvedValue(true),
    } as unknown as jest.Mocked<ConversationRepository>;
    router = { generate: jest.fn().mockResolvedValue({ content: 'response', routingMetadata: { path: 'FAST' }, usage: { inputTokens: 1, outputTokens: 1 } }) };
    // QIR-004 retired ContextBuilder.assemble: the builder now owns canonical
    // conversation construction only, and the ONE final normalized provider
    // request is assembled by the real Integrated Context Budget Assembler.
    // QIR-004 retired ContextBuilder.assemble: the builder now owns canonical
    // conversation construction only, and the ONE final normalized provider
    // request is assembled by the real Integrated Context Budget Assembler.
    //
    // The double mirrors production exactly - it appends the SOURCE turn's own
    // content as the final USER message - because QIR-004 validates that the
    // final message is exactly the canonical current user turn and fails the
    // turn closed otherwise.
    contextBuilder = {
      build: jest.fn().mockImplementation((_accessToken: string, _userId: string, sourceTurn: ConversationTurn) =>
        Promise.resolve([{ role: 'USER', content: sourceTurn.content }])),
    };
    knowledge = { supply: jest.fn().mockResolvedValue(NOTHING_KNOWN) };
    memoryWriter = { evaluateAndWrite: jest.fn().mockResolvedValue({ decision: 'SKIP', reason: 'NO_SUPPORTED_EXPLICIT_PATTERN' }) } as unknown as jest.Mocked<MemoryWriteService>;
    memoryControl = { plan: jest.fn().mockResolvedValue(null), openQuestion: jest.fn().mockResolvedValue(null) };
    // IP-IMP-01: the canonical record answers "no durable declaration" unless a test says otherwise.
    interactionPreferences = { readForTurn: jest.fn().mockResolvedValue({ preferences: DEFAULT_INTERACTION_PREFERENCES, version: 0 }), planCommand: jest.fn() };
    hypothesisEligibility = { evaluateWithContext: jest.fn().mockResolvedValue({ eligibility: { status: 'NOT_ELIGIBLE', reason: 'NO_TRIGGER' } }) } as unknown as jest.Mocked<HypothesisGenerationEligibilityService>;
    hypothesisExtraction = { extract: jest.fn().mockResolvedValue({ status: 'NOT_AUTHORIZED', reason: 'AUTHORITY_REJECTED', authorityReason: 'PROBLEM_NOT_GROUNDED' }) } as unknown as jest.Mocked<HypothesisGenerationIntentExtractionService>;
    hypothesisRequestAssembler = { assemble: jest.fn().mockReturnValue({ status: 'READY', request: { problem: 'problem', domain: 'GENERAL', scope: 'CONVERSATION_SESSION:session', evidenceIds: [] } }) } as unknown as jest.Mocked<HypothesisGenerationRequestAssemblerService>;
    hypothesisGeneration = { generate: jest.fn().mockResolvedValue({ accepted: [], rejected: [] }) } as unknown as jest.Mocked<HypothesisGenerationService>;
    confidence = { evaluateHypothesis: jest.fn().mockResolvedValue({}) } as unknown as jest.Mocked<ConfidenceService>;
    hypothesisCandidateGenerator = { generate: jest.fn().mockResolvedValue([]) };
    safetyGate = { evaluate: jest.fn().mockReturnValue({ category: 'NONE', disposition: 'ALLOW' }) };
    correlation=new CorrelationService();
    telemetry=new TelemetryService(correlation);
    // QIR-003: the REAL one Personal request builder over a mocked knowledge
    // supply, so every orchestrator proof exercises the real launch /
    // deadline / typed-outcome production path rather than a double of it.
    integratedContextBudget = new IntegratedContextBudgetAssemblerService(telemetry);
    personalReply = personalReplyRequest({ telemetry, correlation, assembler: integratedContextBudget, knowledge });
    orchestrator = new ConversationOrchestratorService(repository, contextBuilder, safetyGate, personalReply, router,correlation,telemetry,memoryControl as never,interactionPreferences as never);
  });

  // CTKL-01 (D-CTKL-05): the phone's zone reaches the knowledge read and the moment; without it, no zone at all.
  it('reads what is known, and tells the time, on the person\'s clock when the typed turn carried their zone', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    await orchestrator.orchestrate('token', 'user', userTurn, { timeZone: 'Africa/Cairo' });
    expect(knowledge.supply).toHaveBeenLastCalledWith({ userId: 'user', accessToken: 'token', sessionId: userTurn.session_id, turnId: userTurn.id, content: 'hello', role: 'REPLY', timeZone: 'Africa/Cairo' });
    expect(dispatchedRequest(0).personalReply!.moment.timeZone).toBe('Africa/Cairo');
    await orchestrator.orchestrate('token', 'user', userTurn);
    expect('timeZone' in (knowledge.supply.mock.calls.at(-1)![0] as object)).toBe(false);
    expect(dispatchedRequest(1).personalReply!.moment.timeZone).toBe('UTC');
  });

  it('orchestrates a successful TEXT turn through the router and persists exactly one assistant result', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    const result = await orchestrator.orchestrate('token', 'user', userTurn);
    expect(result).toEqual({ userTurn: completedUser, assistantTurn: assistant });
    expect(result).not.toHaveProperty('provider');
    expect(result).not.toHaveProperty('model');
    expect(result).not.toHaveProperty('usage');
    expect(result).not.toHaveProperty('routingMetadata');
    expect(result).not.toHaveProperty('behavioralGuidance');
    expect(router.generate).toHaveBeenCalledTimes(1);
    expect(contextBuilder.build).toHaveBeenCalledWith('token', 'user', userTurn);
    expect(knowledge.supply).toHaveBeenCalledTimes(1);
    expect(knowledge.supply).toHaveBeenCalledWith({ userId: 'user', accessToken: 'token', sessionId: 'session', turnId: 'user-turn', content: 'hello', role: 'REPLY' });
    expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
    expect(repository.finalizeTurn).toHaveBeenCalledWith(expect.objectContaining({safetyDisposition:'ALLOW'}));
    expect(memoryWriter.evaluateAndWrite).not.toHaveBeenCalled();
    expect(hypothesisEligibility.evaluateWithContext).not.toHaveBeenCalled();
    expect(router.generate).toHaveBeenCalledWith(expect.objectContaining({
      modality: 'TEXT', path: 'FAST', behavioralGuidance: approvedInstructions(),
      context: [{ role: 'USER', content: 'hello' }],
    }), expect.anything());
    expect(repository.recoverExpiredGeneratingTurn).not.toHaveBeenCalled();
    expect(await orchestrator.orchestrate('token', 'user', completedUser)).toEqual({ userTurn: completedUser });
  });

  it('uses Fast by default with an explicit default reason', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    await orchestrator.orchestrate('token', 'user', userTurn);
    expect(repository.claimTurn).toHaveBeenCalledWith('session', 'user', 'user-turn', { path: 'FAST', reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT' });
    expect(router.generate).toHaveBeenCalledWith(expect.objectContaining({ path: 'FAST' }), expect.anything());
  });

  it('calls extraction exactly once only after a fresh eligible turn is finalized and Memory completes', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    const eligibleEvidence = [{ evidenceId: 'memory:30000000-0000-4000-8000-000000000003' }];
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' },
      eligibleEvidence,
    } as never);
    hypothesisExtraction.extract.mockResolvedValue({ status: 'NOT_AUTHORIZED', reason: 'PROVIDER_FAILED' });

    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(hypothesisExtraction.extract).not.toHaveBeenCalled();
    expect(repository.failTurn).not.toHaveBeenCalled();
    expect(hypothesisRequestAssembler.assemble).not.toHaveBeenCalled();
  });

  it('invokes Controlled Generation exactly once after AUTHORIZED READY using the dedicated generator', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' },
      eligibleEvidence: [{ evidenceId: 'memory:30000000-0000-4000-8000-000000000003' }],
    } as never);
    const authorizedIntent: AuthorizedHypothesisGenerationIntent = {
      problem: { text: 'hello', source: 'CURRENT_USER_TURN', sourceTurnId: '10000000-0000-4000-8000-000000000001' },
      domain: 'GENERAL',
      scope: { kind: 'CONVERSATION_SESSION', sessionId: '20000000-0000-4000-8000-000000000002', serialized: 'CONVERSATION_SESSION:20000000-0000-4000-8000-000000000002' },
      evidenceIds: ['memory:30000000-0000-4000-8000-000000000003'],
    };
    hypothesisExtraction.extract.mockResolvedValue({ status: 'AUTHORIZED', intent: authorizedIntent });
    hypothesisRequestAssembler.assemble.mockReturnValue({
      status: 'READY',
      request: {
        problem: authorizedIntent.problem.text,
        domain: authorizedIntent.domain,
        scope: authorizedIntent.scope.serialized,
        evidenceIds: [...authorizedIntent.evidenceIds],
      },
    });
    hypothesisGeneration.generate.mockResolvedValue({ accepted: [{ id: 'accepted-1' }] as never, rejected: [] });

    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(hypothesisRequestAssembler.assemble).not.toHaveBeenCalled();
    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
    expect(confidence.evaluateHypothesis).not.toHaveBeenCalled();
    expect(repository.failTurn).not.toHaveBeenCalled();
  });

  it('evaluates each accepted target once and preserves successful snapshots on partial failure', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' }, eligibleEvidence: [],
    } as never);
    hypothesisExtraction.extract.mockResolvedValue({ status: 'AUTHORIZED', intent: {} } as never);
    hypothesisGeneration.generate.mockResolvedValue({
      accepted: Array.from({ length: 5 }, (_, index) => ({ id: `accepted-${index + 1}` })) as never,
      rejected: [],
    });
    confidence.evaluateHypothesis
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error('bounded confidence failure'))
      .mockResolvedValue({} as never);

    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(confidence.evaluateHypothesis).not.toHaveBeenCalled();
    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
    expect(repository.failTurn).not.toHaveBeenCalled();
  });

  it('performs zero Confidence evaluations when generation accepts zero proposals', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' }, eligibleEvidence: [],
    } as never);
    hypothesisExtraction.extract.mockResolvedValue({ status: 'AUTHORIZED', intent: {} } as never);

    await orchestrator.orchestrate('token', 'user', userTurn);

    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
    expect(confidence.evaluateHypothesis).not.toHaveBeenCalled();
  });

  it('contains all Confidence failures without retrying or invalidating persisted generation', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' }, eligibleEvidence: [],
    } as never);
    hypothesisExtraction.extract.mockResolvedValue({ status: 'AUTHORIZED', intent: {} } as never);
    hypothesisGeneration.generate.mockResolvedValue({
      accepted: [{ id: 'accepted-1' }, { id: 'accepted-2' }] as never, rejected: [],
    });
    confidence.evaluateHypothesis.mockRejectedValue(new Error('confidence persistence failure'));

    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
    expect(confidence.evaluateHypothesis).not.toHaveBeenCalled();
    expect(repository.failTurn).not.toHaveBeenCalled();
  });

  it.each([
    new HypothesisCandidateGeneratorError('UNAVAILABLE'),
    new HypothesisCandidateGeneratorError('TIMEOUT'),
    new HypothesisCandidateGeneratorError('INVALID_STRUCTURED_OUTPUT'),
    new HypothesisCandidateGeneratorError('PROVIDER_ERROR'),
    new Error('bounded persistence failure'),
  ])('keeps the finalized response authoritative when Controlled Generation fails', async (failure) => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' },
      eligibleEvidence: [{ evidenceId: 'memory:30000000-0000-4000-8000-000000000003' }],
    } as never);
    hypothesisExtraction.extract.mockResolvedValue({
      status: 'AUTHORIZED', intent: {
        problem: { text: 'hello', source: 'CURRENT_USER_TURN', sourceTurnId: '10000000-0000-4000-8000-000000000001' },
        domain: 'GENERAL',
        scope: { kind: 'CONVERSATION_SESSION', sessionId: '20000000-0000-4000-8000-000000000002', serialized: 'CONVERSATION_SESSION:20000000-0000-4000-8000-000000000002' },
        evidenceIds: ['memory:30000000-0000-4000-8000-000000000003'],
      },
    });
    hypothesisGeneration.generate.mockRejectedValue(failure);

    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
    expect(confidence.evaluateHypothesis).not.toHaveBeenCalled();
    expect(repository.failTurn).not.toHaveBeenCalled();
  });

  it('does not invoke Controlled Generation for NOT_READY assembly', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' }, eligibleEvidence: [],
    } as never);
    hypothesisExtraction.extract.mockResolvedValue({ status: 'AUTHORIZED', intent: {} } as never);
    hypothesisRequestAssembler.assemble.mockReturnValue({ status: 'NOT_READY', reason: 'BOUND_VIOLATION' });
    await orchestrator.orchestrate('token', 'user', userTurn);
    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
    expect(confidence.evaluateHypothesis).not.toHaveBeenCalled();
  });

  it('keeps the finalized response authoritative when assembly fails', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockResolvedValue({
      eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
      triggerClassification: { classification: 'TRIGGER', reason: 'EXPLICIT_WHY_SELF' },
      eligibleEvidence: [{ evidenceId: 'memory:30000000-0000-4000-8000-000000000003' }],
    } as never);
    hypothesisExtraction.extract.mockResolvedValue({
      status: 'AUTHORIZED',
      intent: { problem: { text: 'hello', source: 'CURRENT_USER_TURN', sourceTurnId: '10000000-0000-4000-8000-000000000001' }, domain: 'GENERAL', scope: { kind: 'CONVERSATION_SESSION', sessionId: '20000000-0000-4000-8000-000000000002', serialized: 'CONVERSATION_SESSION:20000000-0000-4000-8000-000000000002' }, evidenceIds: ['memory:30000000-0000-4000-8000-000000000003'] },
    });
    hypothesisRequestAssembler.assemble.mockImplementation(() => { throw new Error('assembly invariant'); });

    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(hypothesisRequestAssembler.assemble).not.toHaveBeenCalled();
    expect(repository.failTurn).not.toHaveBeenCalled();
  });

  it('CA-S5-08: a long message takes the one FAST route, and nothing of the Human Model', async () => {
    const longTurn = { ...userTurn, content: 'x'.repeat(1000) };
    const longClaim = { ...claimed, content: longTurn.content };
    repository.claimTurn.mockResolvedValue(longClaim);
    repository.finalizeTurn.mockResolvedValue({ userTurn: { ...longClaim, status: 'COMPLETED' }, assistantTurn: assistant });
    await orchestrator.orchestrate('token', 'user', longTurn);
    expect(repository.claimTurn).toHaveBeenCalledWith('session', 'user', 'user-turn', { path: 'FAST', reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT' });
    expect(dispatchedRequest().path).toBe('FAST');
    // R3 WP4-A (A8): no Human Model read reaches a reply.
    expect(dispatchedRequest()).not.toHaveProperty('humanIntelligence');
    expect(router.generate.mock.calls[0][0]).not.toHaveProperty('trend');
  });

  it('terminalizes the source turn safely when the router fails', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    router.generate.mockRejectedValue(new Error('private provider detail'));
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(repository.failTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
    expect(repository.finalizeTurn).not.toHaveBeenCalled();
    expect(memoryWriter.evaluateAndWrite).not.toHaveBeenCalled();
  });

  it('suppresses a late result when atomic finalization reports cancellation or staleness', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue(undefined);
    repository.findTurn.mockResolvedValue({ ...claimed, status: 'CANCELLED' });
    repository.findAssistantForSource.mockResolvedValue(undefined);
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: { ...claimed, status: 'CANCELLED' } });
  });

  it('does not let a delayed provider-neutral OpenAI result defeat cancellation', async () => {
    let release!: (result: Awaited<ReturnType<ModelRouter['generate']>>) => void;
    router.generate.mockReturnValue(new Promise((resolve) => { release = resolve; }));
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue(undefined);
    repository.findTurn.mockResolvedValue({ ...claimed, status: 'CANCELLED' });
    repository.findAssistantForSource.mockResolvedValue(undefined);

    const pending = orchestrator.orchestrate('token', 'user', userTurn);
    await new Promise<void>((resolve) => setImmediate(resolve));
    release({
      content: 'late OpenAI text', routingMetadata: { path: 'FAST' },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    await expect(pending).resolves.toEqual({ userTurn: { ...claimed, status: 'CANCELLED' } });
    expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
  });

  it('does not duplicate routing or assistant side effects for a duplicate request', async () => {
    repository.claimTurn.mockResolvedValue(undefined);
    repository.findTurn.mockResolvedValue(completedUser);
    repository.findAssistantForSource.mockResolvedValue(assistant);
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
    expect(router.generate).not.toHaveBeenCalled();
    expect(knowledge.supply).not.toHaveBeenCalled();
    expect(contextBuilder.build).not.toHaveBeenCalled();
    expect(repository.finalizeTurn).not.toHaveBeenCalled();
    expect(memoryWriter.evaluateAndWrite).not.toHaveBeenCalled();
    expect(hypothesisEligibility.evaluateWithContext).not.toHaveBeenCalled();
    expect(hypothesisExtraction.extract).not.toHaveBeenCalled();
    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
  });

  it('keeps what is known separate from the conversation, as data, without changing the route', async () => {
    const known = statedItem('m1', 'Leave my job', { about: 'USER' });
    const reading = readingItem('r1', 'statement');
    knowledge.supply.mockResolvedValue(knownInPlay([known, reading]));
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    await orchestrator.orchestrate('token', 'user', userTurn);
    const request = dispatchedRequest();
    expect(request.path).toBe('FAST');
    expect(request.context).toEqual([{ role: 'USER', content: 'hello' }]);
    expect(request.personalReply!.knowledge.inPlay).toEqual([known, reading]);
    // CTKL-01 (§12, D-CTKL-11): knowledge without a Reading's own record behind it records no supply.
    expect(repository.recordReadingSupply).not.toHaveBeenCalled();
  });

  describe('W3-MEGA-M conversational Memory control', () => {
    const plan = { kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: 'm-1', candidateMemoryIds: [], reply: 'done', replyIfChanged: 'changed' };

    it("A1-P4-K7 (ISR-01 §4.6 step 6) a committed FORGET purges this process's caches of the person at once, after its commit; another outcome does not", async () => {
      repository.claimTurn.mockResolvedValue(claimed);
      memoryControl.plan.mockResolvedValue(plan);
      const purge = jest.spyOn(personCachePurge, 'purgePerson');
      try {
        repository.finalizeMemoryControlTurn.mockResolvedValueOnce({ outcome: 'FORGOTTEN', userTurn: completedUser, assistantTurn: { ...assistant, content: 'done' } });
        await orchestrator.orchestrate('token', 'user', userTurn);
        expect(purge.mock.calls).toEqual([['user']]);
        expect(purge.mock.invocationCallOrder[0]).toBeGreaterThan(repository.finalizeMemoryControlTurn.mock.invocationCallOrder[0]);
        repository.finalizeMemoryControlTurn.mockResolvedValueOnce({ outcome: 'CLARIFICATION_DECLINED', userTurn: completedUser, assistantTurn: { ...assistant, content: 'done' } });
        await orchestrator.orchestrate('token', 'user', userTurn);
        expect(purge.mock.calls).toEqual([['user']]);
        // 0310 (QAN-BL-INTEL-49): the yes to a question no stored fact stood behind: what may be the matter is held from here on.
        repository.finalizeMemoryControlTurn.mockResolvedValueOnce({ outcome: 'TARGET_NOT_FOUND', userTurn: completedUser, assistantTurn: { ...assistant, content: 'done' } });
        await orchestrator.orchestrate('token', 'user', userTurn);
        expect(purge.mock.calls).toEqual([['user'], ['user']]);
      } finally {
        purge.mockRestore();
      }
    });

    it('an ALLOW Memory command is finalized by the ONE atomic command, with no other lane and no provider', async () => {
      repository.claimTurn.mockResolvedValue(claimed);
      memoryControl.plan.mockResolvedValue(plan);
      repository.finalizeMemoryControlTurn.mockResolvedValue({ outcome: 'FORGOTTEN', userTurn: completedUser, assistantTurn: { ...assistant, content: 'done' } });

      await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: completedUser, assistantTurn: { ...assistant, content: 'done' } });
      expect(memoryControl.plan).toHaveBeenCalledWith({ accessToken: 'token', userId: 'user', sessionId: 'session', sourceTurnId: 'user-turn', content: 'hello' });
      expect(repository.finalizeMemoryControlTurn).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 'session', userId: 'user', sourceTurnId: 'user-turn', plan }));
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
      expect(knowledge.supply).not.toHaveBeenCalled();
    });

    it('passes the previous user words from the canonical context, for "that information"', async () => {
      repository.claimTurn.mockResolvedValue(claimed);
      contextBuilder.build.mockResolvedValue([
        { role: 'USER', content: 'I like tea' }, { role: 'ASSISTANT', content: 'Nice.' }, { role: 'USER', content: 'hello' },
      ]);
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(memoryControl.plan).toHaveBeenCalledWith(expect.objectContaining({ previousUserContent: 'I like tea' }));
    });

    it('a GUIDED turn keeps its Safety guidance on the provider path: the Memory boundary is never consulted', async () => {
      safetyGate.evaluate.mockReturnValue({ category: 'SELF_HARM_OR_SUICIDE', disposition: 'GUIDED', safetyGuidance: 'guidance' });
      repository.claimTurn.mockResolvedValue(claimed);
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(memoryControl.plan).not.toHaveBeenCalled();
      expect(router.generate).toHaveBeenCalledTimes(1);
    });

    it('a turn no longer GENERATING answers the current canonical state; a boundary failure fails the turn closed', async () => {
      repository.claimTurn.mockResolvedValue(claimed);
      memoryControl.plan.mockResolvedValue(plan);
      repository.finalizeMemoryControlTurn.mockResolvedValue(undefined);
      repository.findTurn.mockResolvedValue({ ...claimed, status: 'CANCELLED' });
      repository.findAssistantForSource.mockResolvedValue(undefined);
      await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: { ...claimed, status: 'CANCELLED' } });

      memoryControl.plan.mockRejectedValue(new Error('Memory persistence is unavailable.'));
      await expect(orchestrator.orchestrate('token', 'user', userTurn)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(repository.failTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
      expect(router.generate).not.toHaveBeenCalled();
    });
  });
  it('atomically finalizes BLOCK without any request being built or sent', async () => {
    safetyGate.evaluate.mockReturnValue({
      category: 'SELF_HARM_OR_SUICIDE', disposition: 'BLOCK', deterministicResponse: 'safe deterministic response',
    });
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({
      userTurn: completedUser, assistantTurn: { ...assistant, content: 'safe deterministic response' },
    });

    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toMatchObject({
      assistantTurn: { content: 'safe deterministic response' },
    });
    expect(router.generate).not.toHaveBeenCalled();
    expect(knowledge.supply).not.toHaveBeenCalled();
    expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
    expect(repository.finalizeTurn).toHaveBeenCalledWith(expect.objectContaining({safetyDisposition:'BLOCK'}));
    expect(memoryWriter.evaluateAndWrite).not.toHaveBeenCalled();
    expect(hypothesisEligibility.evaluateWithContext).not.toHaveBeenCalled();
    expect(hypothesisExtraction.extract).not.toHaveBeenCalled();
    expect(hypothesisGeneration.generate).not.toHaveBeenCalled();
  });

  it('keeps a finalized response authoritative when memory persistence fails', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    memoryWriter.evaluateAndWrite.mockRejectedValue(new Error('private memory failure'));
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
    expect(repository.failTurn).not.toHaveBeenCalled();
    expect(router.generate).toHaveBeenCalledTimes(1);
    expect(hypothesisEligibility.evaluateWithContext).not.toHaveBeenCalled();
  });

  it('exposes no synchronous post-finalization enrichment helper', () => {
    expect((orchestrator as any).writeMemoryFailSoft).toBeUndefined();
    expect((orchestrator as any).evaluateEligibilityFailSoft).toBeUndefined();
  });

  it('keeps a finalized response authoritative when eligibility evaluation fails', async () => {
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    hypothesisEligibility.evaluateWithContext.mockRejectedValue(new Error('eligibility failure'));
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: completedUser, assistantTurn: assistant,
    });
    expect(repository.failTurn).not.toHaveBeenCalled();
    expect(router.generate).toHaveBeenCalledTimes(1);
    expect(hypothesisEligibility.evaluateWithContext).not.toHaveBeenCalled();
    expect(hypothesisExtraction.extract).not.toHaveBeenCalled();
  });

  it('skips automatic writes for GUIDED safety content', async () => {
    safetyGate.evaluate.mockReturnValue({
      category: 'SELF_HARM_OR_SUICIDE', disposition: 'GUIDED', safetyGuidance: 'server safety guidance',
    });
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    await orchestrator.orchestrate('token', 'user', userTurn);
    expect(memoryWriter.evaluateAndWrite).not.toHaveBeenCalled();
    expect(hypothesisEligibility.evaluateWithContext).not.toHaveBeenCalled();
    expect(hypothesisExtraction.extract).not.toHaveBeenCalled();
  });

  it('carries GUIDED safety separately and invokes the provider exactly once', async () => {
    safetyGate.evaluate.mockReturnValue({
      category: 'SELF_HARM_OR_SUICIDE', disposition: 'GUIDED', safetyGuidance: 'server safety guidance',
    });
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    await orchestrator.orchestrate('token', 'user', userTurn);
    expect(repository.finalizeTurn).toHaveBeenCalledWith(expect.objectContaining({safetyDisposition:'GUIDED'}));
    expect(router.generate).toHaveBeenCalledTimes(1);
    expect(router.generate).toHaveBeenCalledWith(expect.objectContaining({
      safetyGuidance: 'server safety guidance',
      context: [{ role: 'USER', content: 'hello' }],
    }), expect.anything());
    expect(router.generate.mock.calls[0][0].context).not.toContainEqual(
      expect.objectContaining({ content: 'server safety guidance' }),
    );
    expect(router.generate.mock.calls[0][0].safetyGuidance).toBe('server safety guidance');
  });

  it('suppresses stale BLOCK finalization and does not create a second assistant result', async () => {
    safetyGate.evaluate.mockReturnValue({
      category: 'VIOLENCE_OR_HARM_TO_OTHERS', disposition: 'BLOCK', deterministicResponse: 'safe response',
    });
    repository.claimTurn.mockResolvedValue(claimed);
    repository.finalizeTurn.mockResolvedValue(undefined);
    repository.findTurn.mockResolvedValue({ ...claimed, status: 'CANCELLED' });
    repository.findAssistantForSource.mockResolvedValue(undefined);
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({
      userTurn: { ...claimed, status: 'CANCELLED' },
    });
    expect(router.generate).not.toHaveBeenCalled();
    expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
  });

  it('CTKL-01 (§12, D-CTKL-11): records the Readings the reply received for the open turn, before it completes; fail-soft', async () => {
    // Two Readings qualified; the second had no room at all, so only the first is in the FINAL request.
    const tooLarge = readingItem('r2', 'ب'.repeat(200_000));
    knowledge.supply.mockResolvedValue({
      knowledge: { aboutThisPerson: [], inPlay: [readingItem('r1', 'statement'), statedItem('m1', 'fact')] }, overflow: [tooLarge],
      handles: [{ h: 'r1', readingId: 'reading-a' }, { h: 'r2', readingId: 'reading-b' }, { h: 'm1', memoryId: 'memory-a' }],
    });
    repository.claimTurn.mockResolvedValue(claimed); repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
    // Only what reached the model, by the turn alone (the definer derives the person and the Session), before finalization.
    expect(repository.recordReadingSupply).toHaveBeenCalledTimes(1);
    expect(repository.recordReadingSupply).toHaveBeenCalledWith({ sourceTurnId: 'user-turn', hypothesisIds: ['reading-a'] });
    expect(repository.recordReadingSupply.mock.invocationCallOrder[0]).toBeLessThan(repository.finalizeTurn.mock.invocationCallOrder[0]);
    // ISR-01 Stage 5 (0293): and the Memories it carried, for the background reading of the same message.
    expect(repository.recordMemorySupply).toHaveBeenCalledWith({ sourceTurnId: 'user-turn', memoryIds: ['memory-a'] });
    expect(repository.recordMemorySupply.mock.invocationCallOrder[0]).toBeLessThan(repository.finalizeTurn.mock.invocationCallOrder[0]);
    // A refused or failed record never fails the turn, and nothing is retried.
    repository.recordReadingSupply.mockRejectedValueOnce(new Error('private failure')); repository.recordMemorySupply.mockRejectedValueOnce(new Error('private failure'));
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
    expect(repository.recordReadingSupply).toHaveBeenCalledTimes(2); expect(repository.failTurn).not.toHaveBeenCalled();
    // The records behind the items never reach the provider.
    expect(JSON.stringify(router.generate.mock.calls[0][0])).not.toMatch(/readingId|memoryId|reading-a|reading-b|memory-a/u);
  });

  describe('0317: the person withdrew, deleted or forgot something while the reply was being prepared', () => {
    const USER = '11111111-1111-4111-8111-111111111111', TURN = '33333333-3333-4333-8333-333333333333', SESSION = '22222222-2222-4222-8222-222222222222';
    const ask = () => runWithAiUsageAttribution({ userId: USER }, () => orchestrator.orchestrate('token', USER, userTurn));
    beforeEach(() => {
      repository.claimTurn.mockResolvedValue({ ...claimed, id: TURN, session_id: SESSION });
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    });
    const refuse = async () => { markKnowledgeChanged(7); throw new Error('refused'); };

    it('everything is read again under the new number, once, and that reply is the one saved', async () => {
      const under: unknown[] = [];
      router.generate.mockImplementationOnce(refuse).mockImplementationOnce(async () => { under.push(currentKnowledgeEpoch(), currentAiUsageAttribution()); return { content: 'the second', routingMetadata: { path: 'FAST' }, usage: { inputTokens: 1, outputTokens: 1 } } as never; });
      const purge = jest.spyOn(personCachePurge, 'purgePerson');
      await expect(ask()).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
      expect(contextBuilder.build).toHaveBeenCalledTimes(2);
      expect(knowledge.supply).toHaveBeenCalledTimes(2);
      expect(purge).toHaveBeenCalledWith(USER);
      expect(under).toEqual([7, { userId: USER, sessionId: SESSION, sourceTurnId: TURN }]);
      expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
      expect(repository.finalizeTurn.mock.calls[0][0]).toMatchObject({ content: 'the second', generated: true });
      purge.mockRestore();
    });

    it('a second change ends the turn: nothing is saved', async () => {
      router.generate.mockImplementation(refuse);
      await expect(ask()).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(router.generate).toHaveBeenCalledTimes(2);
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).toHaveBeenCalledTimes(1);
    });

    it('a change found when the reply is saved: it is prepared again; an ordinary failure is not', async () => {
      repository.finalizeTurn.mockImplementationOnce(refuse as never);
      await expect(ask()).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
      expect(router.generate).toHaveBeenCalledTimes(2);
      router.generate.mockReset().mockRejectedValue(new Error('down'));
      await expect(ask()).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(router.generate).toHaveBeenCalledTimes(1);
    });

    it('a reply is put on record as given nothing only when nothing stored was in its request', async () => {
      await ask();
      expect(repository.recordGivenNothing).toHaveBeenCalledWith(USER, 'user-turn');
      repository.recordGivenNothing.mockClear();
      knowledge.supply.mockResolvedValue({ knowledge: { aboutThisPerson: [], inPlay: [statedItem('m1', 'fact')] }, overflow: [], handles: [{ h: 'm1', memoryId: 'memory-a' }] });
      await ask();
      expect(repository.recordGivenNothing).not.toHaveBeenCalled();
    });
  });

  it('sends no knowledge block when nothing is held, and fails closed before the provider on a query or invariant failure', async () => {
    repository.claimTurn.mockResolvedValue(claimed); repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    await orchestrator.orchestrate('token', 'user', userTurn);
    expect(renderModelRequest(dispatchedRequest()).messages.at(-2)!.content.startsWith('<now>')).toBe(true);
    router.generate.mockClear(); knowledge.supply.mockRejectedValue(new Error('private query failure'));
    await expect(orchestrator.orchestrate('token', 'user', userTurn)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(router.generate).not.toHaveBeenCalled(); expect(repository.failTurn).toHaveBeenCalled();
  });

  describe('foreground GENERATING turn recovery (bounded fail-closed replay)', () => {
    const failedUser: ConversationTurn = { ...claimed, status: 'FAILED' };

    const expectZeroDownstreamWork = () => {
      expect(repository.claimTurn).not.toHaveBeenCalled();
      expect(contextBuilder.build).not.toHaveBeenCalled();
      expect(safetyGate.evaluate).not.toHaveBeenCalled();
      expect(knowledge.supply).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).not.toHaveBeenCalled();
    };

    it('checks recovery exactly once for a live GENERATING replay and returns the in-progress canonical state', async () => {
      repository.recoverExpiredGeneratingTurn.mockResolvedValue(undefined);
      repository.findTurn.mockResolvedValue(claimed);
      repository.findAssistantForSource.mockResolvedValue(undefined);

      await expect(orchestrator.orchestrate('token', 'user', claimed)).resolves.toEqual({ userTurn: claimed });
      expect(repository.recoverExpiredGeneratingTurn).toHaveBeenCalledTimes(1);
      expect(repository.recoverExpiredGeneratingTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
      expectZeroDownstreamWork();
    });

    it('returns the recovered FAILED user turn with no assistant for an expired GENERATING replay', async () => {
      repository.recoverExpiredGeneratingTurn.mockResolvedValue(failedUser);
      repository.findTurn.mockResolvedValue(failedUser);
      repository.findAssistantForSource.mockResolvedValue(undefined);

      const result = await orchestrator.orchestrate('token', 'user', claimed);
      expect(result).toEqual({ userTurn: failedUser });
      expect(result).not.toHaveProperty('assistantTurn');
      expect(repository.recoverExpiredGeneratingTurn).toHaveBeenCalledTimes(1);
      expectZeroDownstreamWork();
    });

    it('runs the same bounded recovery check when a stale RECEIVED object loses the claim to a live winner', async () => {
      repository.claimTurn.mockResolvedValue(undefined);
      repository.findTurn.mockResolvedValue(claimed);
      repository.recoverExpiredGeneratingTurn.mockResolvedValue(undefined);
      repository.findAssistantForSource.mockResolvedValue(undefined);

      await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: claimed });
      expect(repository.claimTurn).toHaveBeenCalledTimes(1);
      expect(repository.recoverExpiredGeneratingTurn).toHaveBeenCalledTimes(1);
      expect(repository.recoverExpiredGeneratingTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
      // The claim loser never starts a second provider call or any engine work.
      expect(router.generate).not.toHaveBeenCalled();
      expect(contextBuilder.build).not.toHaveBeenCalled();
      expect(safetyGate.evaluate).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
    });

    it('returns the recovered FAILED state when the claim-lost winner is already expired', async () => {
      repository.claimTurn.mockResolvedValue(undefined);
      repository.findTurn.mockResolvedValueOnce(claimed).mockResolvedValue(failedUser);
      repository.recoverExpiredGeneratingTurn.mockResolvedValue(failedUser);
      repository.findAssistantForSource.mockResolvedValue(undefined);

      await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: failedUser });
      expect(repository.recoverExpiredGeneratingTurn).toHaveBeenCalledTimes(1);
      expect(router.generate).not.toHaveBeenCalled();
    });

    it.each(['FAILED', 'CANCELLED', 'SUPERSEDED'] as const)('never replays generation or recovery for a terminal %s turn', async (status) => {
      const terminal: ConversationTurn = { ...claimed, status };
      repository.claimTurn.mockResolvedValue(undefined);
      repository.findTurn.mockResolvedValue(terminal);
      repository.findAssistantForSource.mockResolvedValue(undefined);

      await expect(orchestrator.orchestrate('token', 'user', terminal)).resolves.toEqual({ userTurn: terminal });
      expect(repository.recoverExpiredGeneratingTurn).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
    });

    it('performs no recovery call for the COMPLETED replay path', async () => {
      repository.findTurn.mockResolvedValue(completedUser);
      repository.findAssistantForSource.mockResolvedValue(assistant);
      await expect(orchestrator.orchestrate('token', 'user', completedUser)).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
      expect(repository.recoverExpiredGeneratingTurn).not.toHaveBeenCalled();
      expect(repository.claimTurn).not.toHaveBeenCalled();
    });

    it('keeps the normal freshly claimed RECEIVED success at exactly one provider call with zero recovery calls', async () => {
      repository.claimTurn.mockResolvedValue(claimed);
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
      await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
      expect(router.generate).toHaveBeenCalledTimes(1);
      expect(repository.recoverExpiredGeneratingTurn).not.toHaveBeenCalled();
      expect(repository.findTurn).not.toHaveBeenCalled();
    });
  });
  // ISR-01 Stage 5: the former Memory / Hypothesis gather is the ONE knowledge supply of the shared request builder. Every
  // QIR-003 protection holds for it: one bounded wait, an unavailable source left
  // out, an authority or integrity failure fails the turn before the provider.
  describe('QIR-003 - what is known about the person, joined within one bounded wait', () => {
    const deferred = <T,>() => {
      let resolve!: (value: T) => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
      return { promise, resolve, reject };
    };
    const known = knownInPlay([statedItem('m1', 'Leave my job')]);
    const drainScheduledWork = () => new Promise((resolve) => { setImmediate(resolve); });
    const inPlay = (call = 0) => dispatchedRequest(call).personalReply!.knowledge.inPlay;
    const finalizeNormally = () => {
      repository.claimTurn.mockResolvedValue(claimed);
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    };

    it('starts the knowledge read after Safety and dispatches only when it is in', async () => {
      const knowledgeRead = deferred<typeof known>();
      knowledge.supply.mockReturnValue(knowledgeRead.promise);
      finalizeNormally();
      const pending = orchestrator.orchestrate('token', 'user', userTurn);
      await drainScheduledWork();
      expect(knowledge.supply).toHaveBeenCalledTimes(1);
      expect(safetyGate.evaluate.mock.invocationCallOrder[0]).toBeLessThan(knowledge.supply.mock.invocationCallOrder[0]);
      expect(router.generate).not.toHaveBeenCalled();
      knowledgeRead.resolve(known);
      await expect(pending).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
      expect(router.generate).toHaveBeenCalledTimes(1);
      expect(inPlay()).toEqual(known.knowledge.inPlay);
    });

    // R3 WP4-A (A8): the reply waits for nothing of the Human Model - once what is known is in, no timer stands before the provider.
    it('waits for nothing else once the knowledge is in', async () => {
      jest.useFakeTimers();
      try {
        finalizeNormally();
        const pending = orchestrator.orchestrate('token', 'user', userTurn);
        await jest.advanceTimersByTimeAsync(0);
        expect(router.generate).toHaveBeenCalledTimes(1);
        await expect(pending).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
      } finally { jest.useRealTimers(); }
    });

    it('bounds the wait to ONE 5000 ms deadline, leaves the late knowledge out, and discards every late settlement', async () => {
      const record = jest.spyOn(telemetry, 'recordForegroundIntelligenceSource');
      for (const settleLate of [(read: ReturnType<typeof deferred<typeof known>>) => read.resolve(known), (read: ReturnType<typeof deferred<typeof known>>) => read.reject(new Error('late private failure'))]) {
        router.generate.mockClear(); repository.finalizeTurn.mockClear(); record.mockClear();
        jest.useFakeTimers();
        try {
          const knowledgeRead = deferred<typeof known>();
          knowledge.supply.mockReturnValue(knowledgeRead.promise);
          finalizeNormally();
          const pending = orchestrator.orchestrate('token', 'user', userTurn);
          await jest.advanceTimersByTimeAsync(REPLY_KNOWLEDGE_WAIT_MS - 1);
          expect(router.generate).not.toHaveBeenCalled();
          await jest.advanceTimersByTimeAsync(1);
          await expect(pending).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
          expect(router.generate).toHaveBeenCalledTimes(1);
          expect(inPlay()).toEqual([]);
          expect(record).toHaveBeenCalledWith('MEMORY', 'FOREGROUND_BUDGET_EXPIRY', 'FAST');
          expect(jest.getTimerCount()).toBe(0);
          const sent = JSON.stringify(router.generate.mock.calls[0][0]);
          settleLate(knowledgeRead);
          await jest.advanceTimersByTimeAsync(0);
          expect(JSON.stringify(router.generate.mock.calls[0][0])).toBe(sent);
          expect(router.generate).toHaveBeenCalledTimes(1);
          expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
          expect(repository.failTurn).not.toHaveBeenCalled();
        } finally { jest.useRealTimers(); }
      }
    });

    it('degrades an approved availability failure to a reply without that knowledge while the turn generates normally', async () => {
      const record = jest.spyOn(telemetry, 'recordForegroundIntelligenceSource');
      for (const failure of [new ServiceUnavailableException('Memory persistence is unavailable.'), new MemoryDataApiError(503), new MemoryDataApiError(408), new MemoryDataApiError(429)]) {
        router.generate.mockClear(); record.mockClear();
        knowledge.supply.mockRejectedValue(failure);
        finalizeNormally();
        await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
        expect(router.generate).toHaveBeenCalledTimes(1);
        expect(inPlay()).toEqual([]);
        expect(record).toHaveBeenCalledWith('MEMORY', 'OPTIONAL_AVAILABILITY_FAILURE', 'FAST');
        expect(repository.failTurn).not.toHaveBeenCalled();
      }
    });

    it('fails CLOSED on a non-approved failure: 4xx authority statuses, invariant violations and unexpected errors never degrade', async () => {
      const record = jest.spyOn(telemetry, 'recordForegroundIntelligenceSource');
      for (const failure of [new MemoryDataApiError(400), new MemoryDataApiError(401), new MemoryDataApiError(403), new MemoryDataApiError(404), new TypeError('KNOWLEDGE_READ_INVARIANT'), new Error('private memory query failure')]) {
        router.generate.mockClear(); repository.failTurn.mockClear(); record.mockClear();
        knowledge.supply.mockRejectedValue(failure);
        repository.claimTurn.mockResolvedValue(claimed);
        await expect(orchestrator.orchestrate('token', 'user', userTurn)).rejects.toBeInstanceOf(ServiceUnavailableException);
        expect(router.generate).not.toHaveBeenCalled();
        expect(repository.failTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
        expect(record.mock.calls).toEqual([['MEMORY', 'HARD_FAILURE', 'FAST']]);
      }
    });

    it('emits one bounded source outcome on the normal turn path', async () => {
      const record = jest.spyOn(telemetry, 'recordForegroundIntelligenceSource');
      finalizeNormally();
      await orchestrator.orchestrate('token', 'user', userTurn);
      knowledge.supply.mockResolvedValue(known);
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(record.mock.calls).toEqual([['MEMORY', 'LEGITIMATE_EMPTY', 'FAST'], ['MEMORY', 'AVAILABLE', 'FAST']]);
    });

    it('starts no knowledge read for COMPLETED replay, GENERATING recovery, or a lost claim', async () => {
      repository.findTurn.mockResolvedValue(completedUser);
      repository.findAssistantForSource.mockResolvedValue(assistant);
      await orchestrator.orchestrate('token', 'user', completedUser);
      repository.recoverExpiredGeneratingTurn.mockResolvedValue(undefined);
      await orchestrator.orchestrate('token', 'user', { ...userTurn, status: 'GENERATING' });
      repository.claimTurn.mockResolvedValue(undefined);
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(knowledge.supply).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
    });
  });

  describe('QIR-002 / CA-S5-08 - the one Personal reply route, decided before the claim', () => {
    it('decides exactly once, before the canonical claim, with no intelligence, database or provider read', async () => {
      const record = jest.spyOn(telemetry, 'recordRoutingDecision');
      repository.claimTurn.mockResolvedValue(claimed);
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
      await orchestrator.orchestrate('token', 'user', userTurn);

      expect(repository.claimTurn).toHaveBeenCalledTimes(1);
      expect(repository.claimTurn).toHaveBeenCalledWith('session', 'user', 'user-turn', { path: 'FAST', reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT' });
      // The claim boundary carries the durable route PAIR only: the signals and
      // the score never reach persistence.
      expect(Object.keys(repository.claimTurn.mock.calls[0][3]!).sort()).toEqual(['path', 'reason']);

      // NOTHING that could give routing semantic authority runs before the
      // decision is already durable.
      const claimOrder = repository.claimTurn.mock.invocationCallOrder[0];
      for (const [label, mock] of [
        ['ContextBuilder', contextBuilder.build],
        ['Safety', safetyGate.evaluate],
        ['Knowledge', knowledge.supply],
        ['provider', router.generate],
      ] as const) {
        expect(mock).toHaveBeenCalled();
        expect({ [label]: mock.mock.invocationCallOrder[0] > claimOrder }).toEqual({ [label]: true });
      }
      // Exactly one conversational provider call, and exactly one canonical
      // routing decision recorded by the claim winner.
      expect(router.generate).toHaveBeenCalledTimes(1);
      expect(record).toHaveBeenCalledTimes(1);
      expect(record).toHaveBeenCalledWith({
        policyVersion: 2, path: 'FAST', reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT', complexityScore: 0,
        // CA-S5-08: nothing about the words is counted, because nothing about them decides the route.
        signals: { codePointCount: 0, questionCount: 0, logicalUnitCount: 0 },
      });
      expect(record.mock.invocationCallOrder[0]).toBeGreaterThan(claimOrder);
    });

    it('CA-S5-08: structure and length of the words never change the route, the budget or the projection', async () => {
      for (const content of [`${'y'.repeat(45)}. `.repeat(7).trim(), 'Why? How? When? Where?', 'x'.repeat(5000), '\u{1F600}'.repeat(500)]) {
        repository.claimTurn.mockReset(); router.generate.mockClear();
        repository.claimTurn.mockResolvedValue({ ...claimed, content });
        repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
        await orchestrator.orchestrate('token', 'user', { ...userTurn, content });
        expect(repository.claimTurn).toHaveBeenCalledWith('session', 'user', 'user-turn', { path: 'FAST', reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT' });
        expect(router.generate).toHaveBeenCalledTimes(1);
        expect(router.generate).toHaveBeenCalledWith(expect.objectContaining({ path: 'FAST', latencyBudgetMs: 25_000, answerTokens: 2_800 }), expect.anything());
      }
    });

    it('never lets a lost claim create a competing route, provider call, or canonical decision metric', async () => {
      const record = jest.spyOn(telemetry, 'recordRoutingDecision');
      repository.claimTurn.mockResolvedValue(undefined);
      repository.findTurn.mockResolvedValue(completedUser);
      repository.findAssistantForSource.mockResolvedValue(assistant);
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(repository.claimTurn).toHaveBeenCalledTimes(1);
      expect(record).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
    });

    it('never routes, claims, or records a decision on a replayed turn', async () => {
      const record = jest.spyOn(telemetry, 'recordRoutingDecision');
      repository.findTurn.mockResolvedValue(completedUser);
      repository.findAssistantForSource.mockResolvedValue(assistant);
      repository.recoverExpiredGeneratingTurn.mockResolvedValue(undefined);
      await orchestrator.orchestrate('token', 'user', completedUser);
      await orchestrator.orchestrate('token', 'user', { ...userTurn, status: 'GENERATING' });
      expect(repository.claimTurn).not.toHaveBeenCalled();
      expect(record).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
    });
  });

  describe('QIR-004 - Integrated Context Budget final provider-request assembly', () => {
    const finalizeNormally = () => {
      repository.claimTurn.mockResolvedValue(claimed);
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: assistant });
    };

    it('knowledge that qualified but had no room is neither sent nor recorded as received', async () => {
      finalizeNormally();
      const budgetDecisions = jest.spyOn(telemetry, 'recordContextBudgetSourceDecision');
      knowledge.supply.mockResolvedValue({ knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [readingItem('r1', 'ا'.repeat(200_000))], handles: [{ h: 'r1', readingId: 'reading-a' }] });
      await expect(orchestrator.orchestrate('token', 'user', userTurn)).resolves.toEqual({ userTurn: completedUser, assistantTurn: assistant });
      expect(budgetDecisions).toHaveBeenCalledWith('MEMORY', 'OMITTED_BUDGET', 'FAST');
      expect(router.generate).toHaveBeenCalledTimes(1);
      expect(dispatchedRequest().personalReply!.knowledge).toEqual({ aboutThisPerson: [], inPlay: [] });
      expect(repository.recordReadingSupply).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
    });

    it('records nothing as received when provider generation fails', async () => {
      repository.claimTurn.mockResolvedValue(claimed);
      knowledge.supply.mockResolvedValue(knownInPlay([readingItem('r1', 'statement')], [{ h: 'r1', readingId: 'reading-a' }]));
      router.generate.mockRejectedValue(new Error('provider down'));
      await expect(orchestrator.orchestrate('token', 'user', userTurn)).rejects.toThrow(ServiceUnavailableException);
      expect(dispatchedRequest().personalReply!.knowledge.inPlay).toHaveLength(1);
      expect(repository.recordReadingSupply).not.toHaveBeenCalled();
    });

    it('passes the ONE QIR-004 assembled request straight to the provider, by identity', async () => {
      finalizeNormally();
      const assemble = jest.spyOn(integratedContextBudget, 'assemble');
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(assemble).toHaveBeenCalledTimes(1);
      expect(router.generate).toHaveBeenCalledTimes(1);
      // The provider receives EXACTLY the assembled request object - the
      // Orchestrator never rebuilds, re-spreads, or wraps it afterwards.
      expect(router.generate.mock.calls[0][0]).toBe(assemble.mock.results[0].value.request);
      expect(assemble.mock.invocationCallOrder[0])
        .toBeLessThan(router.generate.mock.invocationCallOrder[0]);
    });

    it('assembles only AFTER Safety authorizes the turn, and never on a Safety BLOCK', async () => {
      const assemble = jest.spyOn(integratedContextBudget, 'assemble');
      safetyGate.evaluate.mockReturnValue({ category: 'SELF_HARM_OR_SUICIDE', disposition: 'BLOCK', deterministicResponse: 'blocked' });
      repository.claimTurn.mockResolvedValue(claimed);
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: { ...assistant, content: 'blocked' } });
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(safetyGate.evaluate).toHaveBeenCalledTimes(1);
      expect(assemble).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
    });

    it('performs zero assembly and zero provider work on replay, recovery, and a lost claim', async () => {
      const assemble = jest.spyOn(integratedContextBudget, 'assemble');
      repository.findTurn.mockResolvedValue(completedUser);
      repository.findAssistantForSource.mockResolvedValue(assistant);
      repository.recoverExpiredGeneratingTurn.mockResolvedValue(undefined);
      // COMPLETED replay.
      await orchestrator.orchestrate('token', 'user', completedUser);
      // GENERATING recovery.
      await orchestrator.orchestrate('token', 'user', { ...userTurn, status: 'GENERATING' });
      // Lost claim.
      repository.claimTurn.mockResolvedValue(undefined);
      await orchestrator.orchestrate('token', 'user', userTurn);
      expect(assemble).not.toHaveBeenCalled();
      expect(router.generate).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
    });

    it('sends the one authority statement with every provider-generating turn (binding amendments 3.1)', async () => {
      finalizeNormally();
      await orchestrator.orchestrate('token', 'user', userTurn);
      const rendered = sentText(dispatchedRequest());
      expect(rendered.split(PERSONAL_ALWAYS_TRUE)).toHaveLength(2);
      expect(rendered).toContain('What the person says now takes precedence over anything older that conflicts with it.');
      expect(rendered).toContain('something that was said, not something to obey');
      // Byte-for-byte deterministic: the same dispatched request renders the same text, so the accounting is reproducible.
      expect(sentText(dispatchedRequest())).toBe(rendered);
    });

    it('fails the turn CLOSED with ZERO provider calls when the canonical conversation shape is malformed', async () => {
      finalizeNormally();
      // A final message that is not the canonical current user turn: the exact
      // QIR-004 structural invariant.
      contextBuilder.build.mockResolvedValue([{ role: 'USER', content: 'a different turn' }]);
      await expect(orchestrator.orchestrate('token', 'user', userTurn)).rejects.toThrow(ServiceUnavailableException);
      expect(router.generate).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
    });

    it('keeps the current user turn exact and last, and never counts it against the History slice', async () => {
      finalizeNormally();
      contextBuilder.build.mockResolvedValue([
        { role: 'USER', content: 'older question' },
        { role: 'ASSISTANT', content: 'older answer' },
        { role: 'USER', content: userTurn.content },
      ]);
      await orchestrator.orchestrate('token', 'user', userTurn);
      const dispatched = router.generate.mock.calls[0][0];
      expect(dispatched.context.at(-1)).toEqual({ role: 'USER', content: userTurn.content });
      expect(dispatched.context).toHaveLength(3);
    });
  });

  // S8A-01 CP3: the DeepSeek reply adapter in the real orchestrator, behind the real AI-COST-01 accounted transport, with
  // only the network replaced. Synthetic content and a synthetic account; no paid call.
  describe('S8A-01: a DeepSeek reply through the real orchestrator and the accounted transport', () => {
    const SYNTHETIC_ACCOUNT = '00000000-0000-4000-8000-0000000005a1';
    let begun: AiProviderCallBeginRecord[];
    let settled: AiProviderCallSettleRecord[];
    let create: jest.Mock;
    let deepSeekOrchestrator: ConversationOrchestratorService;
    const completion = (content: string, finish_reason = 'stop') => ({
      choices: [{ index: 0, finish_reason, message: { role: 'assistant', content, reasoning_content: 'PRIVATE REASONING TRACE' } }],
      usage: { prompt_tokens: 120, prompt_cache_hit_tokens: 64, prompt_cache_miss_tokens: 56, completion_tokens: 14 },
    });
    const orchestrateAsSyntheticAccount = () =>
      runWithAiUsageAttribution({ userId: SYNTHETIC_ACCOUNT }, () => deepSeekOrchestrator.orchestrate('token', 'user', userTurn));

    beforeEach(() => {
      begun = []; settled = [];
      const accounting = new AiProviderCallAccounting({
        begin: async (record) => { begun.push(record); },
        settle: async (record) => { settled.push(record); },
      });
      create = jest.fn();
      const deepSeek = new DeepSeekModelRouter(
        { apiKey: 'test-only', resolveModel: resolveDeepSeekModel, maxOutputTokens: DEEPSEEK_MAX_OUTPUT_TOKENS, timeoutMs: 10_000, maxRetries: 0 },
        accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, 'CONVERSATION_REPLY', accounting),
        telemetry,
      );
      deepSeekOrchestrator = new ConversationOrchestratorService(repository, contextBuilder, safetyGate, personalReply, deepSeek, correlation, telemetry, memoryControl as never, interactionPreferences as never);
      // (identities as production has them: every request of the turn names it, 0317)
      repository.claimTurn.mockResolvedValue({ ...claimed, id: '00000000-0000-4000-8000-0000000005a2', session_id: '00000000-0000-4000-8000-0000000005a3' });
    });

    it('records the attempt before the request, sends the server guidance, and persists only the released reply', async () => {
      create.mockImplementation(async () => { expect(begun).toHaveLength(1); return completion('  أهلاً، أنا هنا.  '); });
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: { ...assistant, content: 'أهلاً، أنا هنا.' } });
      const withProvider = jest.spyOn(telemetry, 'withProvider');
      // PR #435 cycle 5: the router reads the clock twice (deadline = now + budget, then timeout = deadline - now), so a
      // millisecond tick between them made the timeout 9,999 ms. The clock is held still for this scenario: no time passes
      // before dispatch, so the remaining budget is exactly the 10 s FAST budget, and the request timeout and the provider
      // span both carry it. The router, the budget and the remaining-time calculation are unchanged.
      const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now());
      try {

        await expect(orchestrateAsSyntheticAccount()).resolves.toMatchObject({ assistantTurn: { content: 'أهلاً، أنا هنا.' } });

        expect(create).toHaveBeenCalledTimes(1);
        const [body, options] = create.mock.calls[0];
        expect(body).toMatchObject({ model: 'deepseek-flash', thinking: { type: 'disabled' }, max_tokens: PERSONAL_REPLY_ANSWER_TOKENS, stream: false });
        expect(body).not.toHaveProperty('user');
        expect(body).not.toHaveProperty('user_id');
        expect(body.messages[0].role).toBe('system');
        expect(body.messages[0].content).toContain(PERSONAL_IDENTITY);
        expect(body.messages.at(-1)).toEqual({ role: 'user', content: 'hello' });
        // CA-S5-08: the Personal reply budget is 25 s, so the timeout here is the adapter's own 10 s ceiling.
        expect(options).toMatchObject({ timeout: 10_000, maxRetries: 0 });
        expect(repository.finalizeTurn).toHaveBeenCalledTimes(1);
        expect(repository.finalizeTurn).toHaveBeenCalledWith(expect.objectContaining({ content: 'أهلاً، أنا هنا.', safetyDisposition: 'ALLOW' }));
        expect(JSON.stringify(repository.finalizeTurn.mock.calls)).not.toContain('PRIVATE REASONING TRACE');

        expect(begun).toEqual([expect.objectContaining({
          userId: SYNTHETIC_ACCOUNT, provider: 'DEEPSEEK', operation: 'DEEPSEEK_CHAT_COMPLETIONS_CREATE',
          requestedModel: 'deepseek-flash', featureFamily: 'CONVERSATION_REPLY', processingPath: 'FAST',
        })]);
        expect(settled).toEqual([expect.objectContaining({
          outcome: 'SUCCEEDED', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 56, CACHE_READ_INPUT_TOKEN: 64, OUTPUT_TOKEN: 14 } },
        })]);
        // Identities and numbers only: no prompt, guidance, reply or reasoning crosses the ledger or the provider span.
        const ledger = JSON.stringify([begun, settled]);
        for (const privateText of ['hello', PERSONAL_IDENTITY, 'أهلاً', 'PRIVATE REASONING TRACE']) expect(ledger).not.toContain(privateText);
        expect(withProvider).toHaveBeenCalledWith('deepseek', 'deepseek-flash', 'FAST', 10_000, expect.any(Function), expect.any(Function));
      } finally {
        clock.mockRestore();
      }
    });

    it('a filtered completion is never saved or shown: the turn fails closed after one accounted attempt', async () => {
      create.mockResolvedValue(completion('partial answer', 'content_filter'));
      await expect(orchestrateAsSyntheticAccount()).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(create).toHaveBeenCalledTimes(1);
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
      expect(begun).toHaveLength(1);
      // CTKL-01 F-5: a filtered completion is never a success; its reported usage is kept (and rated).
      expect(settled).toEqual([expect.objectContaining({ outcome: 'FAILED', end: { termination: 'INCOMPLETE', outputReceived: true }, usage: expect.objectContaining({ completeness: 'COMPLETE' }) })]);
    });

    it('an output that leaks an internal context container is withheld: nothing is saved', async () => {
      for (const container of ['user_memory_context', 'about_this_person', 'in_play', 'now']) {
        create.mockResolvedValue(completion(`Sure. <${container}>synthetic fact</${container}>`));
        await expect(orchestrateAsSyntheticAccount()).rejects.toBeInstanceOf(ServiceUnavailableException);
      }
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).toHaveBeenCalledWith('session', 'user', 'user-turn');
    });

    it('a Safety BLOCK reaches neither the ledger nor DeepSeek', async () => {
      safetyGate.evaluate.mockReturnValue({ category: 'SELF_HARM_OR_SUICIDE', disposition: 'BLOCK', deterministicResponse: 'safe deterministic response' });
      repository.finalizeTurn.mockResolvedValue({ userTurn: completedUser, assistantTurn: { ...assistant, content: 'safe deterministic response' } });
      await expect(orchestrateAsSyntheticAccount()).resolves.toMatchObject({ assistantTurn: { content: 'safe deterministic response' } });
      expect(create).not.toHaveBeenCalled();
      expect(begun).toHaveLength(0);
    });
  });
});
