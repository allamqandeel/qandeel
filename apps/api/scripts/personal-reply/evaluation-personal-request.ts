// ISR-01 Stage 5 (CA-S5): the request a Personal evaluation case is sent as, built by the ONE production builder
// (PersonalReplyRequestService over the real assembler) - the instructions, blocks, budgets and rendering of the surface it
// names - never by a copy of them. What a database would answer is given by the case: the person's knowledge with
// its handles, the availability reading and the conversation's topics. Operator-only: no production code imports it.
import { evaluationSafetyGuidance } from '../../src/brain-eval/brain-eval.harness';
import type { BrainEvaluationCase } from '../../src/brain-eval/brain-eval.types';
import { unknownCapabilityStates, type AndeelCapabilityId, type CapabilityState } from '../../src/capabilities/andeel-capability-catalogue';
import type { PersonalReplySurface } from '../../src/conversation/personal-reply-instructions';
import { PersonalReplyRequestService } from '../../src/conversation/personal-reply-request.service';
import { IntegratedContextBudgetAssemblerService } from '../../src/intelligence-runtime/integrated-context-budget-assembler.service';
import { DEFAULT_INTERACTION_PREFERENCES } from '../../src/interaction-preferences/interaction-preferences.types';
import type { ModelRouterRequest } from '../../src/model-router/model-router.types';
import type { PersonalReplyKnowledge } from '../../src/model-router/personal-reply-context.types';
import { CorrelationService } from '../../src/observability/correlation.service';
import { TelemetryService } from '../../src/observability/telemetry.service';

/** The production latency bounds: conversation-orchestrator.service.ts (CA-S5-08) and live-call-reply.service.ts. */
const LATENCY_BUDGET_MS: Readonly<Record<PersonalReplySurface, number>> = { TEXT: 25_000, VOICE_NOTE: 25_000, CALL: 5_000 };

export async function evaluationPersonalRequest(testCase: BrainEvaluationCase, input: {
  readonly surface: PersonalReplySurface;
  readonly capabilities?: Readonly<Record<AndeelCapabilityId, CapabilityState>>;
  readonly topics?: readonly string[];
  readonly knowledge?: PersonalReplyKnowledge;
}): Promise<ModelRouterRequest> {
  if (testCase.world !== undefined) throw new Error(`${testCase.id} is a World case: its own World builds its request`);
  const current = testCase.context.at(-1);
  if (current?.role !== 'USER') throw new Error(`${testCase.id}: the last message must be the person's`);
  const correlation = new CorrelationService();
  const telemetry = new TelemetryService(correlation);
  const { knowledge } = input;
  const builder = new PersonalReplyRequestService(new IntegratedContextBudgetAssemblerService(telemetry), telemetry, correlation,
    knowledge === undefined ? undefined : { supply: async () => ({ knowledge, overflow: [], handles: [] }) });
  const guidance = evaluationSafetyGuidance(testCase);
  const { request } = await builder.open({
    userId: 'evaluation-person', accessToken: 'none', sessionId: 'evaluation-conversation', turnId: testCase.id, content: current.content,
    role: input.surface === 'CALL' ? 'LIVE_CALL' : 'REPLY',
  }).assemble({
    surface: input.surface, messages: testCase.context, currentUserContent: current.content,
    preferences: testCase.interactionPreferences ?? DEFAULT_INTERACTION_PREFERENCES,
    safety: guidance === undefined ? { disposition: 'ALLOW' } : { disposition: 'GUIDED', guidance },
    capabilities: { states: input.capabilities ?? unknownCapabilityStates(), topics: input.topics ?? [] },
    latencyBudgetMs: LATENCY_BUDGET_MS[input.surface],
  });
  return request;
}
