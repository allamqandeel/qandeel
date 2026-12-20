import { CorrectionConfirmationService } from '../knowledge-corrections/correction-confirmation.service';
import { VoiceModule } from '../voice/voice.module';
import { VOICE_NOTE_TURN_RUNNER, type VoiceNoteTurnRunner } from '../voice-media/voice-note-turn.port';
import { CognitionModule } from '../cognition/cognition.module';
import { Module } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { SupabaseAuthService } from '../auth/supabase-auth.service';
import { ConversationController } from './conversation.controller';
import { ConversationContextActivationController } from './conversation-context-activation.controller';
import { ConversationContextActivationService } from './conversation-context-activation.service';
import { ConversationRepository } from './conversation.repository';
import { ConversationTurnWorkRepository } from './conversation-turn-work.repository';
import { ConversationEpisodeRepository } from './conversation-episode.repository';
import { guardForegroundBinding } from './foreground-turn-work';
import { ConversationService } from './conversation.service';
import { SupabaseDataApiService } from './supabase-data-api.service';
import { SupabaseServiceRoleApiService } from './supabase-service-role-api.service';
import { ConversationOrchestratorService } from './conversation-orchestrator.service';
import { ModelRouterModule } from '../model-router/model-router.module';
import { CONTEXT_BUILDER } from './context-builder.types';
import { ContextBuilderService } from './context-builder.service';
import { BehavioralResponsePolicyService } from './behavioral-response-policy.service';
import { BEHAVIORAL_RESPONSE_POLICY } from './behavioral-response-policy.types';
import { SafetyResponseGateService } from './safety-response-gate.service';
import { SAFETY_RESPONSE_GATE } from './safety-response-gate.types';
import { MemoryModule } from '../memory/memory.module';
import { HimModule } from '../human-model/him.module';
import { ObservabilityModule } from '../observability/observability.module';
import { HypothesisModule } from '../hypothesis/hypothesis.module';
import { RecommendationModule } from '../recommendation/recommendation.module';
import { InteractionPreferencesModule } from '../interaction-preferences/interaction-preferences.module';
import { ReplyIntentsModule } from '../reply-intents/reply-intents.module';
import { BoundedForegroundIntelligenceGathererService } from '../intelligence-runtime/bounded-foreground-intelligence-gatherer.service';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import { QuestionForegroundSelectionService } from '../question/question-foreground-selection.service';
import { ConversationTemporalController } from './conversation-temporal.controller';
import type { CuSegmentationBinding, CuSegmentationBindingFactory } from '../conversation-unit/conversation-temporal-establishment.service';
import { TemporalDeliveryRepository } from '../conversation-unit/temporal-delivery.repository';
import { BrainCuSegmentationProvider } from '../conversation-unit/brain-cu-segmentation.provider';
import { DEFAULT_CU_SEGMENTATION_TIMEOUT_MS, loadCuSegmentationBrainConfig } from '../conversation-unit/cu-segmentation-provider.config';
import { MAX_UNITS_PER_COMMIT_BATCH } from '../conversation-unit/conversation-unit.types';
import { DEFAULT_FOCUS_RESOLUTION_TIMEOUT_MS } from '../conversational-focus/focus-resolution-provider.config';
import { DEFAULT_THREAD_ESTABLISHMENT_TIMEOUT_MS } from '../thread-establishment/thread-establishment-provider.config';
import { DEFAULT_THREAD_CONTINUITY_TIMEOUT_MS } from '../thread-lifecycle/thread-continuity-provider.config';
import { brainFocusResolutionBinding, type FocusResolutionBindingFactory } from '../conversational-focus/focus-resolution-binding';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { UnifiedRetrievalService } from '../hypothesis/unified-retrieval.service';
import { brainInterpretationBinding } from '../interpretation/interpretation-binding';
import { readInterpretationWorldTopics } from '../interpretation/interpretation-provider.config';
import { InterpretationRuntime } from '../interpretation/interpretation-runtime';
import { brainThreadEstablishmentBinding, type ThreadEstablishmentBindingFactory } from '../thread-establishment/thread-establishment-binding';
import { brainThreadContinuityBinding, type ThreadContinuityBindingFactory } from '../thread-lifecycle/thread-continuity-binding';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { withRetryReplay } from '../model-router/retry-replay-brain-client';
import { ConversationSemanticEstablishmentService, interpretationWorstCaseMs } from '../live-focus/conversation-semantic-establishment.service';
import { DatabaseBackgroundPermitGate, UNGATED_BACKGROUND_PERMITS, type BackgroundPermitGate } from '../live-analysis/background-permits';
import { BACKGROUND_PERMIT_GATE, CALL_ANALYSIS_CLAIM_BOUND_MS, CallAnalysisWorkerHost, callAnalysisWorkerEnabled } from '../live-analysis/call-analysis-worker.host';
import { ConsolidationWorkerHost } from '../live-analysis/consolidation-worker.host';
import { CALL_ANALYSIS_POLICY, callAnalysisClaimBoundMs, configuredLayerTimeoutMs, type CallAnalysisChainTimeouts } from '../live-analysis/call-analysis.worker';
import { PostResponseIntelligenceModule } from '../post-response-intelligence/post-response-intelligence.module';
import { ConversationSemanticRuntimeRepository } from '../live-focus/conversation-semantic-runtime.repository';
import { ConversationHistoricalProjectionController } from './conversation-historical-projection.controller';
import { HistoricalProjectionRepository } from '../historical-projection/historical-projection.repository';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import type { ModelRouter } from '../model-router/model-router.types';
import { TelemetryService } from '../observability/telemetry.service';
import { LIVE_CALL_MODEL_ROUTER, LiveCallReplyService } from './live-call-reply.service';
import { productionLiveCallRouter } from './live-call-model-router';
import { LIVE_CALL_ATTENTION, LiveAttentionHost, productionLiveCallAttention } from '../live-attention/live-attention.provider';
import type { LiveCallAttention } from '../voice/call-turn/live-call-attention.port';

/**
 * T-03A2: the LAZY CU segmentation binding.
 *
 * `useValue` registers the FACTORY, never its product, so nothing is
 * constructed and no configuration is read at Nest bootstrap. The real DeepSeek
 * adapter - and therefore the `DEEPSEEK_API_KEY` requirement - materializes only
 * on the first actual CU evaluation, so starting the application and running
 * unrelated tests never depends on a provider credential.
 */
export const CU_SEGMENTATION_BINDING_FACTORY = Symbol('CU_SEGMENTATION_BINDING_FACTORY');

function brainSegmentationBinding(): CuSegmentationBinding {
  const config = loadCuSegmentationBrainConfig();
  return {
    // AI-COST-01: every segmentation attempt passes the one accounting boundary.
    provider: new BrainCuSegmentationProvider(config, withRetryReplay('CU_SEGMENTATION', createStructuredBrain('CU_SEGMENTATION', config, 'CU_SEGMENTATION', productionAiProviderCallAccounting()))),
    providerName: config.provider,
    providerModel: config.model,
  };
}

/**
 * T-03D: the three semantic provider bindings the FINAL chain reuses - B1
 * focus resolution (T-03B1b2), B2 Thread establishment (T-03B2b3) and B3
 * Thread continuity (T-03B3). Each registered value is a FACTORY: creating it
 * reads nothing; calling it happens only inside an actual establishment run,
 * after the replay / partial gate. Effective Live Focus has NO provider
 * factory: it is a deterministic reduction (D-01).
 */
export const FOCUS_RESOLUTION_BINDING_FACTORY = Symbol('FOCUS_RESOLUTION_BINDING_FACTORY');
export const THREAD_ESTABLISHMENT_BINDING_FACTORY = Symbol('THREAD_ESTABLISHMENT_BINDING_FACTORY');
export const THREAD_CONTINUITY_BINDING_FACTORY = Symbol('THREAD_CONTINUITY_BINDING_FACTORY');

/**
 * CTKL-01 T6-B R3: the configured timeouts of one claimed call-analysis item's provider chain, read here - the one wiring
 * that may reach those layers' directories - for the worker's derived claim bound (callAnalysisClaimBoundMs).
 */
export function callAnalysisChainTimeouts(environment: NodeJS.ProcessEnv = process.env): CallAnalysisChainTimeouts {
  return {
    segmentationMs: configuredLayerTimeoutMs(environment, 'CU_SEGMENTATION_TIMEOUT_MS', DEFAULT_CU_SEGMENTATION_TIMEOUT_MS),
    focusMs: configuredLayerTimeoutMs(environment, 'FOCUS_RESOLUTION_TIMEOUT_MS', DEFAULT_FOCUS_RESOLUTION_TIMEOUT_MS),
    threadMs: configuredLayerTimeoutMs(environment, 'THREAD_ESTABLISHMENT_TIMEOUT_MS', DEFAULT_THREAD_ESTABLISHMENT_TIMEOUT_MS),
    continuityMs: configuredLayerTimeoutMs(environment, 'THREAD_CONTINUITY_TIMEOUT_MS', DEFAULT_THREAD_CONTINUITY_TIMEOUT_MS),
    unitsPerHalf: MAX_UNITS_PER_COMMIT_BATCH,
  };
}

// S8B-03 (CP1): VoiceModule (the transcription worker and its port binding) is composed here because a committed Voice
// Note's turn runs through ConversationService (VOICE_NOTE_TURN_RUNNER); its routes and repository arrive re-exported.
@Module({
  // CTKL-01 T6-B: PostResponseIntelligenceModule for its lane-done publisher (the live analysis worker's frontier wake).
  // RECOVERY-01 Task 9: ReplyIntentsModule for ANDEEL's capability truth and the reply intents ledger (Personal only).
  imports: [CognitionModule, ModelRouterModule, MemoryModule, HimModule, HypothesisModule, RecommendationModule, ObservabilityModule, InteractionPreferencesModule, VoiceModule, PostResponseIntelligenceModule, ReplyIntentsModule],
  // QHIA-011A: the explicit session context activation entry is its own
  // authenticated controller. It is a separate product command surface, never
  // part of create-turn input and never reached from a normal turn.
  // T-03A2 / T-03D: the authenticated temporal + Live Focus read surface is its
  // own controller. It is delivery/catch-up transport only, never a Timeline
  // or history API.
  // T-03C: the authenticated historical disclosure read (V = Disclose(K(TC),
  // depth, inspection)) is its own controller too: an owner-scoped read of ONE
  // covered Session at ONE addressable Session Position, never a write.
  controllers: [ConversationController, ConversationContextActivationController, ConversationTemporalController, ConversationHistoricalProjectionController],
  providers: [
    SupabaseAuthService,
    SupabaseAuthGuard,
    SupabaseDataApiService,
    SupabaseServiceRoleApiService,
    // ISR-01 Stage 3 (§2.6): the reply intent CONFIRM_CORRECTION (behind ANDEEL_KNOWLEDGE_CORRECTIONS).
    CorrectionConfirmationService,
    ConversationRepository,
    ConversationTurnWorkRepository,
    // ISR-01 WP1.2 (0240): the episode repository - derived records, read only by the episode consolidation (WP2.2). Nothing
    // in the present architecture calls it: no reply, turn commit or call path waits on an episode.
    ConversationEpisodeRepository,
    ContextBuilderService,
    { provide: CONTEXT_BUILDER, useExisting: ContextBuilderService },
    SafetyResponseGateService,
    { provide: SAFETY_RESPONSE_GATE, useExisting: SafetyResponseGateService },
    BehavioralResponsePolicyService,
    { provide: BEHAVIORAL_RESPONSE_POLICY, useExisting: BehavioralResponsePolicyService },
    // QIR-003: the narrow bounded Memory + Hypothesis foreground gatherer over
    // the EXISTING MemoryRetrieverService and HypothesisReasoningContextService
    // (exported by the already-imported MemoryModule and HypothesisModule). It
    // introduces no new repository, no new Data API boundary and no new
    // database authority.
    BoundedForegroundIntelligenceGathererService,
    // QIR-006: the narrow bounded formal Question foreground selection service
    // over the EXISTING explicit service-role channel and telemetry - exactly
    // one selection RPC per provider-generating ALLOW turn, no new repository,
    // no new Data API boundary, and no provider call of any kind.
    QuestionForegroundSelectionService,
    // QIR-004: the ONE final normalized provider-request assembly boundary. It
    // depends only on the already-imported ObservabilityModule telemetry and
    // the provider-neutral guidance renderer: no new repository, no new Data
    // API boundary, no new database authority, and no migration.
    IntegratedContextBudgetAssemblerService,
    ConversationOrchestratorService,
    // T-03A2 / T-03D: the committed-CU / Session-clock / semantic-chain
    // boundary. The classes under `conversation-unit/` and `live-focus/` carry
    // no Nest decorator by design - those directories stay framework-agnostic -
    // so they are registered here through explicit factories with their exact
    // authority channel: the ONE final semantic coordinator through the
    // SERVICE-ROLE channel, and the owner-scoped live reads (LH + LF) through
    // the AUTHENTICATED channel. The temporary T-03A2-only temporal
    // establishment service and its unit repository are NOT registered any
    // more: after the T-03D cutover exactly one application path writes
    // Session Positions, and it always carries B1, the Thread layer and LF.
    {
      provide: TemporalDeliveryRepository,
      useFactory: (dataApi: SupabaseDataApiService) => new TemporalDeliveryRepository(dataApi),
      inject: [SupabaseDataApiService],
    },
    // T-03C: the owner-scoped Layer-A projection read (K(TC)) through the
    // AUTHENTICATED channel; `historical-projection/` is framework-agnostic and
    // carries no Nest decorator, so it is registered through an explicit factory.
    {
      provide: HistoricalProjectionRepository,
      useFactory: (dataApi: SupabaseDataApiService) => new HistoricalProjectionRepository(dataApi),
      inject: [SupabaseDataApiService],
    },
    // PROD-SEC-02: each foreground semantic provider is reached only through a binding guarded by the request's
    // foreground deadline, so no provider request opens after it. The frozen provider classes stay untouched.
    // AI-COST-01: and each one's transport client passes the one provider-call accounting boundary.
    { provide: CU_SEGMENTATION_BINDING_FACTORY, useValue: guardForegroundBinding(brainSegmentationBinding) },
    { provide: FOCUS_RESOLUTION_BINDING_FACTORY, useValue: guardForegroundBinding(brainFocusResolutionBinding(process.env, productionAiProviderCallAccounting())) },
    { provide: THREAD_ESTABLISHMENT_BINDING_FACTORY, useValue: guardForegroundBinding(brainThreadEstablishmentBinding(process.env, productionAiProviderCallAccounting())) },
    { provide: THREAD_CONTINUITY_BINDING_FACTORY, useValue: guardForegroundBinding(brainThreadContinuityBinding(process.env, productionAiProviderCallAccounting())) },
    {
      provide: ConversationSemanticRuntimeRepository,
      useFactory: (serviceApi: SupabaseServiceRoleApiService) => new ConversationSemanticRuntimeRepository(serviceApi),
      inject: [SupabaseServiceRoleApiService],
    },
    {
      provide: ConversationSemanticEstablishmentService,
      useFactory: (
        repository: ConversationSemanticRuntimeRepository,
        segmentation: CuSegmentationBindingFactory,
        focus: FocusResolutionBindingFactory,
        thread: ThreadEstablishmentBindingFactory,
        continuity: ThreadContinuityBindingFactory,
        permits: BackgroundPermitGate,
        interpretation: InterpretationRuntime,
        // TASK 11: a written exchange's analysis is handed to the durable analysis order only where a worker drains it in
        // this process (the worker's own switch); with no worker the request establishes inline, as before.
        // ISR-01 Stage 2 (WP2.1): the unified interpretation is composed here and acts only for a person whose
        // INTERPRETATION activation mode an operator set to SHADOW or ACTIVE (0235); everyone is LEGACY today.
      ) => new ConversationSemanticEstablishmentService(repository, segmentation, focus, thread, continuity, permits,
        // ISR-01 Stage 2 (P-2): an interpretation asked inside a request must be able to end inside its foreground deadline.
        { handOffToAnalysisOrder: callAnalysisWorkerEnabled(), interpretation, interpretationWorstCaseMs: () => interpretationWorstCaseMs(process.env) }),
      inject: [
        ConversationSemanticRuntimeRepository,
        CU_SEGMENTATION_BINDING_FACTORY,
        FOCUS_RESOLUTION_BINDING_FACTORY,
        THREAD_ESTABLISHMENT_BINDING_FACTORY,
        THREAD_CONTINUITY_BINDING_FACTORY,
        BACKGROUND_PERMIT_GATE,
        InterpretationRuntime,
      ],
    },
    // ISR-01 Stage 2 (WP2.1): `interpretation/` is framework-agnostic (no Nest decorator), so its runtime is registered
    // through an explicit factory. Its binding is lazy: the adapter and its credential are read on the first interpretation
    // of a SHADOW or ACTIVE person, never at bootstrap. Its provider is reached through the ONE structured-brain factory
    // (role and feature family INTERPRETATION): accounted, consent-gated, provider-selected like every other role. It runs
    // only in post-reply analysis, so no foreground deadline guards it and no model call is placed before the reply.
    {
      provide: InterpretationRuntime,
      useFactory: (serviceApi: SupabaseServiceRoleApiService, gate: CognitionGateService, retrieval: UnifiedRetrievalService) =>
        new InterpretationRuntime(serviceApi, gate, retrieval, brainInterpretationBinding(process.env, productionAiProviderCallAccounting()),
          readInterpretationWorldTopics(process.env)),
      inject: [SupabaseServiceRoleApiService, CognitionGateService, UnifiedRetrievalService],
    },
    // S8B-05 CP3 (A1 §3): the PostgreSQL-shared background permits - one per call analysis half, text exchange
    // establishment and post-response execution, across instances. A test process is ungated (no database there).
    {
      provide: BACKGROUND_PERMIT_GATE,
      useFactory: (serviceApi: SupabaseServiceRoleApiService): BackgroundPermitGate =>
        (process.env.NODE_ENV === 'test' ? UNGATED_BACKGROUND_PERMITS : new DatabaseBackgroundPermitGate(serviceApi)),
      inject: [SupabaseServiceRoleApiService],
    },
    ConversationService,
    // S8B-03: the one runner of a committed Voice Note turn - the same Orchestrator path as a typed turn.
    {
      provide: VOICE_NOTE_TURN_RUNNER,
      useFactory: (conversations: ConversationService): VoiceNoteTurnRunner => ({
        run: (userId, accessToken, sessionId, turnId, options) => conversations.runCommittedTurn(userId, accessToken, sessionId, turnId, options),
      }),
      inject: [ConversationService],
    },
    // QHIA-011A: the narrow facade over the EXISTING QHIA-006 relevance
    // authority. HimModule already provides and exports
    // HimSessionContextBindingService and its one repository, so no second
    // binding repository, no second Data API boundary, and no new database
    // authority is introduced.
    ConversationContextActivationService,
    // S8B-05 CP2 (contract §5): the live call's REALTIME reply. Its router is its own (FAST without thinking, first token
    // 2 000 ms, 5 000 ms, max_tokens 160) over the call's keep-alive transport (L1), selected at its first generation like
    // the text reply's; a test process binds none, so no call turn is answered there. The service registers itself into
    // VoiceModule's LiveCallConversationBinding at start.
    {
      provide: LIVE_CALL_MODEL_ROUTER,
      useFactory: (telemetry: TelemetryService): ModelRouter | null => {
        return process.env.NODE_ENV === 'test' ? null : productionLiveCallRouter(telemetry);
      },
      inject: [TelemetryService],
    },
    LiveCallReplyService,
    // S8B-05 CP3: the Durable Ordered Analysis Worker - Live Analysis DURING the call, one half at a time, in 0191's order.
    // CTKL-01 T6-B R3: its claim bound, derived from the chain's configured timeouts.
    { provide: CALL_ANALYSIS_CLAIM_BOUND_MS, useFactory: (): number => callAnalysisClaimBoundMs(CALL_ANALYSIS_POLICY.permitWaitMs, callAnalysisChainTimeouts()) },
    CallAnalysisWorkerHost,
    // ISR-01 Stage 2 (WP2.2 / WP2.3): the scoped consolidation worker. INERT unless ISR_CONSOLIDATION_WORKER=on (and never in
    // a test process); its binding is lazy, so nothing is read or asked until a row of a SHADOW / ACTIVE person is claimed.
    ConsolidationWorkerHost,
    // INTEL-LIVE-01 CP1: the call's provisional attention lane - OFF unless LIVE_CALL_PROVISIONAL_ATTENTION is ON; a test
    // process binds none. The host registers it into VoiceModule's LiveCallAttentionBinding at start.
    {
      provide: LIVE_CALL_ATTENTION,
      useFactory: (serviceApi: SupabaseServiceRoleApiService, permits: BackgroundPermitGate): LiveCallAttention | null =>
        (process.env.NODE_ENV === 'test' ? null : productionLiveCallAttention(process.env, serviceApi, permits)),
      inject: [SupabaseServiceRoleApiService, BACKGROUND_PERMIT_GATE],
    },
    LiveAttentionHost,
  ],
  exports: [ConversationEpisodeRepository],
})
export class ConversationModule {}
