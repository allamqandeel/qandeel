import 'reflect-metadata';
import { ConversationOrchestratorService } from '../conversation/conversation-orchestrator.service';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { ConversationTurn } from '../conversation/conversation.types';
import { composeServerGuidance, type ModelRouterRequest } from '../model-router/model-router.types';
import { buildHumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics';
import { knownInPlay, personalReplyRequest, sentText, statedItem } from '../conversation/testing/personal-reply-request.fixture';
import { HimTurnContextSelectionService } from './him-turn-context-selection.service';
import { HimIntelligenceSnapshotService } from './him-intelligence-snapshot.service';
import { HimReasoningConsumptionService } from './him-reasoning-consumption.service';
import { HimFastDeepConsumptionService } from './him-fast-deep-consumption.service';
import { HimInteractionAdaptationService } from './him-interaction-adaptation.service';
import { HimSituationStressConsumptionService } from './him-situation-stress-consumption.service';
import { HimSituationStressRepository } from './him-situation-stress.repository';
import { HimDecisionAttentionConsumptionService } from './him-decision-attention-consumption.service';
import { HimDecisionAttentionRepository } from './him-decision-attention.repository';
import { HimGoalMotivationConsumptionService } from './him-goal-motivation-consumption.service';
import { HimGoalMotivationRepository } from './him-goal-motivation.repository';
import { HimRelationshipCommunicationConsumptionService } from './him-relationship-communication-consumption.service';
import { HimRelationshipCommunicationRepository } from './him-relationship-communication.repository';
import { HimCrossContextForegroundAggregationService } from './him-cross-context-foreground-aggregation.service';
import { HimCrossContextForegroundRepository } from './him-cross-context-foreground.repository';
import type { HimSnapshotSourceRow } from './him-intelligence-snapshot.types';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';

const inputSession = '20000000-0000-4000-8000-000000000001';
const claimedSession = '20000000-0000-4000-8000-000000000002';
const turnId = '10000000-0000-4000-8000-000000000001';
const canonicalUser = '30000000-0000-4000-8000-000000000001';
const generated = '2026-08-24T00:00:00.000Z';
const slots = [['hse.stress', 1], ['hse.energy', 2], ['hse.attention', 5]] as const;
const active = (metricKey: string, order: number): HimSnapshotSourceRow => ({
  generated_at: generated, slot_order: order, metric_key: metricKey, definition_version: 1,
  semantic_type: 'STATE', context_kind: 'CONVERSATION_SESSION', context_id: claimedSession,
  active_binding_id: `binding-${metricKey}`, active_instrument_id: `instrument-${metricKey}`,
  active_instrument_version: 1, active_scale_reference: `scale-${metricKey}`, active_scale_version: 1,
  active_model_id: `model-${metricKey}`, active_model_version: 1,
  measurement_event_id: null, event_observed_at: null, measurement_observation_id: null,
  response_code: null, observation_instrument_id: null, observation_instrument_version: null,
  observation_scale_reference: null, observation_scale_version: null, snapshot_id: null,
  value_state: null, numeric_value: null, validity_status: null, snapshot_provenance: null,
  calculation_result_id: null, canonical_binding_id: null, snapshot_scale_reference: null,
  snapshot_scale_version: null, result_state: null, result_numeric_value: null,
  result_model_id: null, result_model_version: null, result_provenance: null,
  result_confidence_state: null, result_confidence_reference: null, source_binding_status: null,
  source_instrument_id: null, source_instrument_version: null, source_scale_reference: null,
  source_scale_version: null, source_model_id: null, source_model_version: null,
});
const assessed = (metricKey: string, order: number, numericValue = 3): HimSnapshotSourceRow => {
  const row = active(metricKey, order);
  return { ...row, measurement_event_id: `event-${metricKey}`, event_observed_at: '2026-08-23T00:00:00.000Z',
    measurement_observation_id: `observation-${metricKey}`,
    response_code: ['', 'VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH'][numericValue],
    observation_instrument_id: row.active_instrument_id, observation_instrument_version: 1,
    observation_scale_reference: row.active_scale_reference, observation_scale_version: 1,
    snapshot_id: `snapshot-${metricKey}`, value_state: 'ASSESSED', numeric_value: numericValue,
    validity_status: 'VALID', snapshot_provenance: 'QANDEEL_HIM_RUNTIME_FOUNDATION_V1',
    calculation_result_id: `result-${metricKey}`, canonical_binding_id: row.active_binding_id,
    snapshot_scale_reference: row.active_scale_reference, snapshot_scale_version: 1,
    result_state: 'ASSESSED', result_numeric_value: numericValue, result_model_id: row.active_model_id,
    result_model_version: 1, result_provenance: 'QANDEEL_HIM_CALCULATION_RUNTIME_V1',
    result_confidence_state: 'UNASSESSED', result_confidence_reference: null, source_binding_status: 'ACTIVE',
    source_instrument_id: row.active_instrument_id, source_instrument_version: 1,
    source_scale_reference: row.active_scale_reference, source_scale_version: 1,
    source_model_id: row.active_model_id, source_model_version: 1 };
};
const rows = {
  FULL: slots.map(([key, order], index) => assessed(key, order, index + 2)),
  PARTIAL: [assessed('hse.stress', 1, 2), active('hse.energy', 2), assessed('hse.attention', 5, 4)],
  EMPTY: slots.map(([key, order]) => active(key, order)),
};
const userTurn = (content = 'hello'): ConversationTurn => ({
  id: turnId, session_id: inputSession, role: 'USER', status: 'RECEIVED', content,
  processing_path: null, routing_reason: null, source_turn_id: null, idempotency_key: 'request',
  created_at: generated, updated_at: generated, completed_at: null,
});
const claimed = (content = 'hello'): ConversationTurn => ({ ...userTurn(content), session_id: claimedSession, status: 'GENERATING' });

/** The Human Model's own services over a repository answering these rows. RE-ANCHORED by R3 WP4-A (A8, the Product Owner's decision of 2026-12-31): the Human Model takes no part in a reply. */
function humanModel(sourceRows: HimSnapshotSourceRow[]) {
  const snapshotRepository = { readIntelligenceSnapshot: jest.fn().mockResolvedValue(sourceRows) };
  return { snapshotRepository, selector: new HimTurnContextSelectionService(), snapshot: new HimIntelligenceSnapshotService(snapshotRepository as never),
    bridge: new HimReasoningConsumptionService(), policy: new HimFastDeepConsumptionService(), adaptation: new HimInteractionAdaptationService() };
}

/** The REAL cross-context aggregate over its four REAL consumers; each has its own Data API double, so a fallback would be seen. */
function crossContext() {
  const rejecting = (name: string) => ({ request: jest.fn().mockRejectedValue(new Error(`foundation gate: ${name} transport unavailable`)) });
  const aggregateDataApi = rejecting('cross-context foreground');
  const direct = { situationStress: rejecting('situation stress'), decisionAttention: rejecting('decision attention'), goalMotivation: rejecting('goal motivation'), relationshipCommunication: rejecting('relationship communication') };
  const aggregate = new HimCrossContextForegroundAggregationService(new HimCrossContextForegroundRepository(aggregateDataApi as never),
    new HimSituationStressConsumptionService(new HimSituationStressRepository(direct.situationStress as never)),
    new HimDecisionAttentionConsumptionService(new HimDecisionAttentionRepository(direct.decisionAttention as never)),
    new HimGoalMotivationConsumptionService(new HimGoalMotivationRepository(direct.goalMotivation as never)),
    new HimRelationshipCommunicationConsumptionService(new HimRelationshipCommunicationRepository(direct.relationshipCommunication as never)));
  return { aggregate, aggregateDataApi, direct };
}

function setup(content = 'hello') {
  const repository = { claimTurn: jest.fn().mockResolvedValue(claimed(content)), recordGivenNothing: jest.fn().mockResolvedValue(true), finalizeTurn: jest.fn().mockResolvedValue({ userTurn: { ...claimed(content), status: 'COMPLETED' }, assistantTurn: { ...claimed(content), id: '30000000-0000-4000-8000-000000000003', role: 'ASSISTANT', status: 'COMPLETED', content: 'response' } }), failTurn: jest.fn(), findTurn: jest.fn(), findAssistantForSource: jest.fn() };
  // QIR-004 retired ContextBuilder.assemble; the builder owns canonical
  // conversation construction only, and the final USER message must be exactly
  // the canonical current user turn.
  const contextBuilder = { build: jest.fn().mockResolvedValue([{ role: 'USER', content }]) };
  const safety = { evaluate: jest.fn().mockReturnValue({ category: 'NONE', disposition: 'ALLOW' }) };
  // ISR-01 Stage 5: what is known about the person reaches a reply through the ONE knowledge supply.
  const knowledge = { supply: jest.fn().mockResolvedValue(knownInPlay([statedItem('m1', 'memory-only')])) };
  const router = { generate: jest.fn().mockResolvedValue({ content: 'response', routingMetadata: { path: 'FAST' }, usage: { inputTokens: 1, outputTokens: 1 } }) };
  const correlation = new CorrelationService();
  const telemetry = new TelemetryService(correlation);
  const orchestrator = new ConversationOrchestratorService(repository as never, contextBuilder as never, safety as never, personalReplyRequest({ telemetry, correlation, knowledge }), router,correlation,telemetry,{ plan: jest.fn().mockResolvedValue(null), openQuestion: jest.fn().mockResolvedValue(null) } as never,{ readForTurn: jest.fn().mockResolvedValue({ preferences: DEFAULT_INTERACTION_PREFERENCES, version: 0 }), planCommand: jest.fn() } as never);
  return { orchestrator, repository, safety, knowledge, router };
}

describe('Foundation integration / regression gate v1', () => {
  it.each(['FULL', 'PARTIAL', 'EMPTY'] as const)('executes the real Snapshot -> Bridge -> policy chain for %s coverage', async (coverage) => {
    const { snapshot, bridge, policy } = humanModel(rows[coverage]);
    const canonical = await snapshot.getSnapshot('access-token', 'CONVERSATION_SESSION', claimedSession);
    const reasoning = bridge.transform(canonical);
    expect(policy.project('FAST', reasoning)).toMatchObject({ coverageState: coverage, eligibleMetricCount: 3, contextId: claimedSession });
  });

  it('selects the exact claimed session and compiles its FAST state into the one provider envelope, apart from Memory', async () => {
    const { selector, snapshot, snapshotRepository, bridge, policy, adaptation } = humanModel(rows.PARTIAL);
    const selection = selector.select(claimed());
    const reasoning = bridge.transform(await snapshot.getSnapshot('access-token', selection.contextKind, selection.contextId));
    expect(snapshotRepository.readIntelligenceSnapshot).toHaveBeenCalledWith('access-token', { contextKind: 'CONVERSATION_SESSION', contextId: claimedSession });
    // QHIA-013: the session reasoning data sits inside the ONE Human Intelligence
    // envelope, with the internal session UUID stripped and every remaining FAST
    // field - metricKey included - preserved exactly.
    const humanIntelligence = buildHumanIntelligenceProviderSemantics({ himContext: policy.project('FAST', reasoning), himInteractionAdaptation: adaptation.derive(reasoning) })!;
    const sessionReasoningContext = humanIntelligence.sessionReasoningContext!;
    expect(sessionReasoningContext).toMatchObject({ consumptionMode: 'FAST', eligibleMetricCount: 3 });
    expect(sessionReasoningContext).not.toHaveProperty('contextId');
    expect(sessionReasoningContext.metrics.map((metric) => Object.keys(metric))).toEqual(Array(3).fill(['metricKey', 'knowledgeState', 'ordinalCategory']));
    expect(sessionReasoningContext.metrics).toContainEqual({ metricKey: 'hse.energy', knowledgeState: 'UNKNOWN', ordinalCategory: null });
    const rendered = composeServerGuidance({ behavioralGuidance: '', humanIntelligence });
    expect(rendered).toContain('<him_reasoning_context>'); expect(rendered).toContain('FAST intentionally omits timestamps');
    expect(rendered).not.toContain('<in_play>');
  });

  it('a reply asks the Human Model for nothing and carries nothing of it', async () => {
    // Nothing of it can be asked: the orchestrator is given no Human Model service at all.
    const dependencies = (Reflect.getMetadata('design:paramtypes', ConversationOrchestratorService) as Array<{ name?: string }>).map((type) => type?.name ?? '');
    expect(dependencies).toContain('ConversationRepository');
    expect(dependencies.filter((name) => /^Him/u.test(name))).toEqual([]);
    const { orchestrator, router } = setup();
    await orchestrator.orchestrate('access-token', canonicalUser, userTurn());
    expect(router.generate).toHaveBeenCalledTimes(1);
    const request = router.generate.mock.calls[0][0] as ModelRouterRequest;
    expect(request).toMatchObject({ path: 'FAST', personalReply: { knowledge: { inPlay: [{ statement: 'memory-only' }] } } });
    for (const field of ['humanIntelligence',
      'himContext', 'himInteractionAdaptation', 'himSessionReflectionGuidance', 'himSituationStressGuidance',
      'himDecisionAttentionGuidance', 'himGoalMotivationGuidance', 'himRelationshipCommunicationGuidance',
      'himBrainContext',
    ]) expect(request).not.toHaveProperty(field);
    expect(request.context).toEqual([{ role: 'USER', content: 'hello' }]);
    const sent = sentText(request);
    expect(sent.lastIndexOf('<in_play>')).toBeLessThan(sent.indexOf('memory-only'));
    for (const block of ['<him_reasoning_context>', '<him_brain_context>', 'Human Intelligence', 'hse.']) expect(sent).not.toContain(block);
  });

  it('keeps a long message on the one FAST route (CA-S5-08)', async () => {
    const content = 'x'.repeat(1000); const { orchestrator, repository, router } = setup(content);
    await orchestrator.orchestrate('access-token', 'user', userTurn(content));
    expect(repository.claimTurn.mock.calls[0][3]).toEqual({ path: 'FAST', reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT' });
    const request = router.generate.mock.calls[0][0] as ModelRouterRequest;
    expect(request.path).toBe('FAST');
    expect(request).not.toHaveProperty('humanIntelligence');
  });

  it('the DEEP projection still exposes semantic metadata without provenance or trends', async () => {
    const { snapshot, bridge, policy } = humanModel(rows.PARTIAL);
    const himContext = policy.project('DEEP', bridge.transform(await snapshot.getSnapshot('access-token', 'CONVERSATION_SESSION', claimedSession)));
    const humanIntelligence = buildHumanIntelligenceProviderSemantics({ himContext })!;
    const sessionReasoningContext = humanIntelligence.sessionReasoningContext!;
    expect(sessionReasoningContext).toMatchObject({ consumptionMode: 'DEEP', contextKind: 'CONVERSATION_SESSION' });
    expect(sessionReasoningContext).not.toHaveProperty('contextId');
    const unknown = sessionReasoningContext.metrics.find((metric) => metric.knowledgeState === 'UNKNOWN')!;
    expect(unknown).toMatchObject({ unknownReason: 'NO_MEASUREMENT', ordinalCategory: null, observationQualifier: null, observedAt: null, freshnessState: 'UNASSESSED', confidenceState: 'UNASSESSED', validityStatus: null });
    for (const forbidden of ['measurementEventId','measurementObservationId','calculationResultId','canonicalBindingId','scaleReference','instrumentId','modelId','trend',claimedSession]) expect(JSON.stringify(sessionReasoningContext)).not.toContain(forbidden);
    expect(composeServerGuidance({ behavioralGuidance: '', humanIntelligence })).toContain('does not authorize trend or decay inference');
  });

  it('short-circuits BLOCK before knowledge and Router', async () => {
    const s = setup(); s.safety.evaluate.mockReturnValue({ category: 'RISK', disposition: 'BLOCK', deterministicResponse: 'safe' });
    await s.orchestrator.orchestrate('access-token', 'user', userTurn());
    expect(s.knowledge.supply).not.toHaveBeenCalled(); expect(s.router.generate).not.toHaveBeenCalled();
  });

  it('performs zero knowledge/model work for COMPLETED and claim-miss currentResult paths', async () => {
    const completed = setup(); completed.repository.findTurn.mockResolvedValue({ ...userTurn(), status: 'COMPLETED' });
    await completed.orchestrator.orchestrate('access-token', 'user', { ...userTurn(), status: 'COMPLETED' });
    expect(completed.knowledge.supply).not.toHaveBeenCalled(); expect(completed.router.generate).not.toHaveBeenCalled();
    const missed = setup(); missed.repository.claimTurn.mockResolvedValue(undefined); await missed.orchestrator.orchestrate('access-token', 'user', userTurn());
    expect(missed.knowledge.supply).not.toHaveBeenCalled(); expect(missed.router.generate).not.toHaveBeenCalled();
  });

  it('the Snapshot service rejects malformed rows whole, never repairing them', async () => {
    const malformed = rows.FULL.map((row, index) => index ? row : { ...row, metric_key: 'hse.energy' });
    await expect(humanModel(malformed).snapshot.getSnapshot('access-token', 'CONVERSATION_SESSION', claimedSession)).rejects.toThrow('INTEGRITY_FAILURE');
  });

  it('the real aggregate issues EXACTLY ONE cross-context request when read, and no direct QHIA-007/QHIA-008/QHIA-010/QHIA-011 request', async () => {
    const { aggregate, aggregateDataApi, direct } = crossContext();
    // An unavailable aggregate is a rejection to its reader, never a fabricated all-NONE answer.
    await expect(aggregate.read(canonicalUser, 'access-token', claimedSession)).rejects.toThrow('cross-context foreground transport unavailable');
    // One aggregate request against the migration-0060 aggregate-v3 RPC,
    // carrying only the authenticated user and the exact owned session. The
    // retired aggregate-v1 and aggregate-v2 endpoints are never requested.
    expect(aggregateDataApi.request).toHaveBeenCalledTimes(1);
    expect(aggregateDataApi.request.mock.calls[0][1]).toBe('rpc/read_him_session_cross_context_foreground_v3');
    expect(JSON.parse(aggregateDataApi.request.mock.calls[0][2].body as string)).toEqual({ p_user_id: canonicalUser, p_session_id: claimedSession });
    // No separate, fallback, or backup request exists after its failure.
    for (const dataApi of Object.values(direct)) expect(dataApi.request).not.toHaveBeenCalled();
  });
});
