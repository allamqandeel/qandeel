import { IntegratedContextBudgetAssemblerService } from './integrated-context-budget-assembler.service';
import {
  GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES,
  HISTORY_BUDGET_BYTES,
  HUMAN_INTELLIGENCE_BUDGET_BYTES,
  HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES,
  IntegratedContextBudgetInvariantError,
  MANDATORY_CORE_BUDGET_BYTES,
  MEMORY_BUDGET_BYTES,
  QUESTION_BUDGET_BYTES,
  GLOBAL_MODEL_INPUT_TOKEN_BUDGET,
  MANDATORY_CORE_BUDGET_TOKENS,
  HISTORY_BUDGET_TOKENS,
  MEMORY_BUDGET_TOKENS,
  HUMAN_INTELLIGENCE_BUDGET_TOKENS,
  HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS,
  QUESTION_BUDGET_TOKENS,
  RESOURCE_BYTES_PER_BUDGET_TOKEN,
  MODEL_OUTPUT_RESERVE_TOKENS,
  MODEL_REQUEST_TOKEN_CEILING,
  type IntegratedContextAssemblyInput,
  type IntegratedContextAssemblyResult,
  type IntegratedContextBudgetSource,
  type IntegratedContextSourceDecision,
} from './integrated-context-budget-contract';
import type { QuestionContextV1 } from '../question/question-context.types';
import {
  composeServerGuidance,
  hypothesisContextItemBytes,
  hypothesisContextItemTokenUnits,
  hypothesisRecommendationFixedBytes,
  hypothesisRecommendationFixedTokenUnits,
  type ModelRouterContextMessage,
  type ModelRouterMemoryContext,
} from '../model-router/model-router.types';
import {
  estimateSerializedRequestTokens,
  INPUT_TOKEN_ESTIMATE_SCALE,
  inputTokenUnits,
  MESSAGE_OVERHEAD_TOKEN_UNITS,
  REQUEST_OVERHEAD_TOKEN_UNITS,
  tokensFromUnits,
} from '../model-router/input-token-estimate';
import { OPENAI_LIVE_CALL, OPENAI_MAX_OUTPUT_TOKENS } from '../model-router/providers/openai/openai-model-router.config';
import { OPENAI_REASONING_EFFORTS, openAIMaxOutputTokens } from '../model-router/providers/openai/openai-client';
import { DEEPSEEK_LIVE_CALL, DEEPSEEK_MAX_OUTPUT_TOKENS } from '../model-router/providers/deepseek/deepseek-model-router.config';
import { buildHumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics';
import type { HumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics.types';
import type { HimModelContext } from '../human-model/him-fast-deep-consumption.types';
import type { HimInteractionAdaptation } from '../human-model/him-interaction-adaptation.types';
import type { HimBrainContext } from '../human-model/him-brain-context.types';
import type {
  HypothesisReasoningContext,
  HypothesisReasoningItem,
} from '../hypothesis/hypothesis-reasoning-context.types';
import type { RecommendationGroundingContext } from '../recommendation/recommendation-grounding.types';
import type { TelemetryService } from '../observability/telemetry.service';

// QIR-004 Integrated Context Budget & Conflict Resolution v1.
//
// Every proof here is a DETERMINISTIC PURE FIXTURE. There is no real provider
// call, no network, no database, no timer, and no timing assertion: QIR-004 is
// a structural budget, not a latency task.

const utf8 = (value: string): number => Buffer.byteLength(value, 'utf8');

const BEHAVIOR = 'server-owned behavioral policy';
const CURRENT_USER = 'the canonical current user turn';

const telemetryDouble = () => ({
  recordContextBudgetSourceDecision: jest.fn(),
  recordContextBudgetBytes: jest.fn(),
});

const assembler = (telemetry: unknown = telemetryDouble()) =>
  new IntegratedContextBudgetAssemblerService(telemetry as TelemetryService);

const exchange = (userContent: string, assistantContent: string): ModelRouterContextMessage[] => [
  { role: 'USER', content: userContent },
  { role: 'ASSISTANT', content: assistantContent },
];

const conversation = (
  history: ReadonlyArray<ModelRouterContextMessage>,
  currentUserContent = CURRENT_USER,
): Pick<IntegratedContextAssemblyInput, 'messages' | 'currentUserContent'> => ({
  messages: [...history, { role: 'USER', content: currentUserContent }],
  currentUserContent,
});

const input = (overrides: Partial<IntegratedContextAssemblyInput> = {}): IntegratedContextAssemblyInput => ({
  task: 'CONVERSATIONAL_RESPONSE',
  path: 'FAST',
  complexity: 'LOW',
  behavioralGuidance: BEHAVIOR,
  ...conversation([]),
  locale: 'und',
  modality: 'TEXT',
  latencyBudgetMs: 3_000,
  costBudget: 'LOW',
  safetyLevel: 'STANDARD',
  ...overrides,
});

// Independent re-measurement through the SAME canonical renderer the production
// boundary uses. Nothing here re-implements the rendering.
const baseGuidanceBytes = (safetyGuidance?: string): number =>
  utf8(composeServerGuidance({ behavioralGuidance: BEHAVIOR, ...(safetyGuidance ? { safetyGuidance } : {}) }));
const contributionBytes = (
  source: Partial<Parameters<typeof composeServerGuidance>[0]>,
  safetyGuidance?: string,
): number =>
  utf8(composeServerGuidance({ behavioralGuidance: BEHAVIOR, ...(safetyGuidance ? { safetyGuidance } : {}), ...source }))
  - baseGuidanceBytes(safetyGuidance);

const decisionFor = (
  result: IntegratedContextAssemblyResult,
  source: IntegratedContextBudgetSource,
): IntegratedContextSourceDecision => result.decisions.find((decision) => decision.source === source)!;

// ---------------------------------------------------------------------------
// Human Intelligence fixtures.
// ---------------------------------------------------------------------------
const SESSION_CONTEXT_ID = '11111111-2222-4333-8444-555555555555';

const himContext = (metricCount: number): HimModelContext => ({
  contractVersion: 1, source: 'HIM_REASONING_CONTEXT', sourceSnapshotContractVersion: 1,
  contextKind: 'CONVERSATION_SESSION', contextId: SESSION_CONTEXT_ID, coverageState: 'PARTIAL',
  eligibleMetricCount: 3, knownMetricCount: 2, unknownMetricCount: 1,
  freshnessPolicy: 'UNASSESSED', confidencePolicy: 'UNASSESSED', consumptionMode: 'DEEP',
  metrics: Array.from({ length: metricCount }, (_, index) => ({
    metricKey: `hse.fixture-metric-${index}`, knowledgeState: 'UNKNOWN' as const, ordinalCategory: null,
    unknownReason: 'NO_MEASUREMENT' as const, observationQualifier: null, observedAt: null,
    freshnessState: 'UNASSESSED' as const, confidenceState: 'UNASSESSED' as const, validityStatus: null,
  })),
});

const himInteractionAdaptation: HimInteractionAdaptation = {
  contractVersion: 1, source: 'HIM_REASONING_CONTEXT', sourceSnapshotContractVersion: 1,
  contextKind: 'CONVERSATION_SESSION', contextId: SESSION_CONTEXT_ID, adaptationState: 'ACTIVE',
  directives: {
    responseDensity: 'COMPACT', cognitiveLoad: 'REDUCED', branching: 'SINGLE_TRACK',
    steeringPressure: 'REDUCED', deliveryPacing: 'CALMER', stepBatching: 'ONE_AT_A_TIME',
  },
  drivers: ['STRESS_HIGH_OR_VERY_HIGH'],
};

const himBrainContext: HimBrainContext = {
  contractVersion: 1, source: 'QANDEEL_HIM_BRAIN_CONTEXT_V1', availability: 'AVAILABLE',
  signals: [
    { slot: 'DECISION_SELF_CONFIDENCE', numericValue: 2, semanticMappingStatus: 'RESOLVED', semanticType: 'STATE', freshnessState: 'UNASSESSED', confidenceState: 'UNASSESSED' },
    { slot: 'GOAL_CONSISTENCY', numericValue: 4, semanticMappingStatus: 'RESOLVED', semanticType: 'STATE', freshnessState: 'UNASSESSED', confidenceState: 'UNASSESSED' },
  ],
};

// The canonical all-active QHIA-013 envelope: exactly the frozen fixture whose
// incremental provider-guidance footprint is 6427 UTF-8 bytes.
const QHIA_013_ALL_ACTIVE_INCREMENTAL_BYTES = 6427;
const allActiveHumanIntelligence = (): HumanIntelligenceProviderSemantics => buildHumanIntelligenceProviderSemantics({
  himContext: {
    contractVersion: 1, source: 'HIM_REASONING_CONTEXT', sourceSnapshotContractVersion: 1,
    contextKind: 'CONVERSATION_SESSION', contextId: SESSION_CONTEXT_ID, coverageState: 'PARTIAL',
    eligibleMetricCount: 3, knownMetricCount: 2, unknownMetricCount: 1,
    freshnessPolicy: 'UNASSESSED', confidencePolicy: 'UNASSESSED', consumptionMode: 'DEEP',
    metrics: [
      { metricKey: 'hse.stress', knowledgeState: 'KNOWN', ordinalCategory: 'HIGH', unknownReason: null, observationQualifier: 'LATEST_KNOWN', observedAt: '2026-01-01T00:00:00.000Z', freshnessState: 'UNASSESSED', confidenceState: 'UNASSESSED', validityStatus: 'VALID' },
      { metricKey: 'hse.attention', knowledgeState: 'KNOWN', ordinalCategory: 'LOW', unknownReason: null, observationQualifier: 'LATEST_KNOWN', observedAt: '2026-01-01T00:00:00.000Z', freshnessState: 'UNASSESSED', confidenceState: 'UNASSESSED', validityStatus: 'VALID' },
      { metricKey: 'hse.energy', knowledgeState: 'UNKNOWN', ordinalCategory: null, unknownReason: 'NO_MEASUREMENT', observationQualifier: null, observedAt: null, freshnessState: 'UNASSESSED', confidenceState: 'UNASSESSED', validityStatus: null },
    ],
  },
  himInteractionAdaptation: {
    ...himInteractionAdaptation,
    drivers: ['STRESS_HIGH_OR_VERY_HIGH', 'ATTENTION_LOW_OR_VERY_LOW'],
  },
  himSessionReflectionGuidance: { contractVersion: 1, guidanceState: 'ACTIVE', directive: 'GENTLE_REFLECTION_INVITATION' },
  himSituationStressGuidance: { contractVersion: 1, guidanceState: 'ACTIVE', directive: 'REDUCE_INTERACTION_BURDEN' },
  himDecisionAttentionGuidance: { contractVersion: 1, guidanceState: 'ACTIVE', directive: 'REDUCE_PRESENTATION_BURDEN' },
  himGoalMotivationGuidance: { contractVersion: 1, guidanceState: 'ACTIVE', directive: 'REDUCE_GOAL_ACTION_BURDEN' },
  himRelationshipCommunicationGuidance: { contractVersion: 1, guidanceState: 'ACTIVE', directive: 'STRUCTURE_RELATIONSHIP_COMMUNICATION' },
  himBrainContext,
})!;

// An envelope whose ACTUAL rendered contribution exceeds the 8 KiB slice.
const oversizedHumanIntelligence = (): HumanIntelligenceProviderSemantics =>
  buildHumanIntelligenceProviderSemantics({ himContext: himContext(200) })!;

// ---------------------------------------------------------------------------
// Hypothesis / Recommendation fixtures.
// ---------------------------------------------------------------------------
const hypothesisItem = (statement: string): HypothesisReasoningItem => ({
  statement, type: 'BEHAVIORAL', domain: 'GENERAL', scope: 'CONVERSATION_SESSION:fixture',
  origin: 'SYSTEM_GENERATED', status: 'ACTIVE', hypothesisVersion: 1,
  currentlyEligibleSupportingEvidenceCount: 2, currentlyEligibleContradictingEvidenceCount: 1,
  assumptions: ['the user keeps the same schedule'],
  disconfirmingConditions: ['the user reports a different schedule'],
  confidence: { state: 'NOT_EVALUATED_FOR_CURRENT_VERSION', targetVersion: 1 },
});

const hypothesisContext = (statements: ReadonlyArray<string>): HypothesisReasoningContext => ({
  contractVersion: 1, source: 'QANDEEL_HYPOTHESIS_REASONING_CONTEXT', coverageState: 'AVAILABLE',
  candidateHypothesisCount: statements.length, includedHypothesisCount: statements.length, truncated: false,
  hypotheses: statements.map((statement) => hypothesisItem(statement)),
});

const recommendationContext: RecommendationGroundingContext = {
  contractVersion: 1, source: 'QANDEEL_HYPOTHESIS_REASONING_CONTEXT', sourceContractVersion: 1,
  currentVersionConfidenceCoverage: 'PARTIAL',
  actionableMissingInformationCodes: ['NO_ELIGIBLE_EVIDENCE', 'UNVERIFIED_ASSUMPTIONS'],
  unverifiedAssumptionsPresent: true, contradictingEvidencePresent: true, sourceTruncated: false,
};

const smallHypothesisContext = hypothesisContext(['the user prefers concrete next steps']);
const oversizedHypothesisContext = hypothesisContext(
  Array.from({ length: 8 }, (_, index) => `${'h'.repeat(3_200)}-${index}`),
);

// ---------------------------------------------------------------------------
// QIR-006 Question fixtures. The canonical sanitized package is tiny; the
// oversized variant proves the ATOMIC budget bound is total over the type,
// never merely over today's canonical objective text.
// ---------------------------------------------------------------------------
const questionContext: QuestionContextV1 = {
  contractVersion: 1, source: 'QANDEEL_QUESTION_ENGINE', questionType: 'VALIDATION', answerFormat: 'FREE_TEXT',
  informationObjective: 'Ask the user to confirm, reject, or clarify one important unresolved assumption in the current topic.',
};
const oversizedQuestionContext: QuestionContextV1 = {
  ...questionContext,
  informationObjective: 'q'.repeat(9_000),
};

describe('QIR-004 exact frozen provider-neutral budget partition', () => {
  it('freezes the exact v1 constants', () => {
    expect(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES).toBe(131072);
    expect(MANDATORY_CORE_BUDGET_BYTES).toBe(65536);
    expect(HISTORY_BUDGET_BYTES).toBe(16384);
    expect(MEMORY_BUDGET_BYTES).toBe(8192);
    expect(HUMAN_INTELLIGENCE_BUDGET_BYTES).toBe(8192);
    expect(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES).toBe(24576);
    expect(QUESTION_BUDGET_BYTES).toBe(8192);
  });

  it('partitions the global ceiling exactly: the QIR-006 Question slice consumed the former reserve and the total is unchanged', () => {
    const allocated = MANDATORY_CORE_BUDGET_BYTES + HISTORY_BUDGET_BYTES + MEMORY_BUDGET_BYTES
      + HUMAN_INTELLIGENCE_BUDGET_BYTES + HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES + QUESTION_BUDGET_BYTES;
    // The QIR-006 supersession moved no other slice by a single byte: the
    // Question slice is exactly the former 8 KiB reserve, and the six
    // partitions sum exactly to the frozen 131072-byte global ceiling.
    expect(allocated).toBe(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES);
    expect(QUESTION_BUDGET_BYTES).toBe(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES - (MANDATORY_CORE_BUDGET_BYTES
      + HISTORY_BUDGET_BYTES + MEMORY_BUDGET_BYTES + HUMAN_INTELLIGENCE_BUDGET_BYTES + HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES));
  });
});

describe('QIR-004 UTF-8 measurement and exact accounting identity', () => {
  it('counts ASCII history content as one byte per character', () => {
    const result = assembler().assemble(input(conversation(exchange('a'.repeat(100), 'b'.repeat(200)))));
    expect(decisionFor(result, 'HISTORY').retainedBytes).toBe(300);
    expect(result.finalTextBytes).toBe(result.mandatoryCoreBytes + 300);
  });

  it('counts Arabic content by UTF-8 bytes, never by JavaScript .length', () => {
    const arabic = 'س'.repeat(1_000);
    expect(arabic.length).toBe(1_000);
    const result = assembler().assemble(input(conversation(exchange(arabic, ''))));
    expect(decisionFor(result, 'HISTORY').retainedBytes).toBe(2_000);
  });

  it('counts non-BMP emoji surrogate pairs as four bytes each, never as two code units', () => {
    const emoji = '😀'.repeat(500);
    expect(emoji.length).toBe(1_000);
    const result = assembler().assemble(input(conversation(exchange(emoji, ''))));
    expect(decisionFor(result, 'HISTORY').retainedBytes).toBe(2_000);
  });

  it('charges the current user turn by UTF-8 bytes inside Mandatory Core', () => {
    const mixed = `${'ص'.repeat(10)}${'🙂'.repeat(5)}ascii`;
    const result = assembler().assemble(input(conversation([], mixed)));
    expect(result.mandatoryCoreBytes).toBe(baseGuidanceBytes() + 20 + 20 + 5);
  });

  it('budgets Memory by its rendered contribution AFTER canonical markup escaping, never by raw content length', () => {
    const memoryContext: ModelRouterMemoryContext[] = [{ type: 'GOAL', content: '<goal> & </goal>' }];
    const result = assembler().assemble(input({ memoryContext }));
    const rendered = composeServerGuidance(result.request);
    expect(rendered).toContain('\\u003cgoal\\u003e \\u0026 \\u003c/goal\\u003e');
    // Each escaped markup character costs SIX rendered bytes, so the rendered
    // contribution is strictly larger than the raw content length.
    expect(decisionFor(result, 'MEMORY').retainedBytes).toBe(contributionBytes({ memoryContext }));
    expect(decisionFor(result, 'MEMORY').retainedBytes).toBeGreaterThan(memoryContext[0].content.length);
  });

  it('reconciles source accounting EXACTLY to the final normalized rendered request', () => {
    const memoryContext: ModelRouterMemoryContext[] = [{ type: 'GOAL', content: 'leave work earlier' }];
    const result = assembler().assemble(input({
      ...conversation([...exchange('older question', 'older answer'), ...exchange('newer question', 'newer answer')]),
      safetyGuidance: 'safety guidance for this turn',
      memoryContext,
      humanIntelligence: allActiveHumanIntelligence(),
      hypothesisContext: smallHypothesisContext,
      recommendationContext,
    }));
    // 1. The final total equals the canonical definition, measured on the REAL
    //    assembled request through the REAL renderer.
    const canonicalTotal = utf8(composeServerGuidance(result.request))
      + result.request.context.reduce((total, message) => total + utf8(message.content), 0);
    expect(result.finalTextBytes).toBe(canonicalTotal);
    // 2. The per-source accounting reconciles to it exactly.
    const accounted = result.mandatoryCoreBytes
      + result.decisions.reduce((total, decision) => total + decision.retainedBytes, 0);
    expect(result.finalTextBytes).toBe(accounted);
  });
});

describe('QIR-004 Mandatory Core', () => {
  it('retains hard Behavioral Guidance, Safety Guidance, the charter, and the exact current user turn last', () => {
    const result = assembler().assemble(input({
      ...conversation(exchange('older question', 'older answer')),
      safetyGuidance: 'safety guidance for this turn',
    }));
    expect(result.request.behavioralGuidance).toBe(BEHAVIOR);
    expect(result.request.safetyGuidance).toBe('safety guidance for this turn');
    const rendered = composeServerGuidance(result.request);
    expect(rendered.split('Integrated intelligence authority for this turn:')).toHaveLength(2);
    expect(result.request.context.at(-1)).toEqual({ role: 'USER', content: CURRENT_USER });
    expect(result.mandatoryCoreBytes)
      .toBe(baseGuidanceBytes('safety guidance for this turn') + utf8(CURRENT_USER));
  });

  it('accepts Mandatory Core at EXACTLY 64 KiB', () => {
    const currentUserContent = 'u'.repeat(MANDATORY_CORE_BUDGET_BYTES - baseGuidanceBytes());
    const result = assembler().assemble(input(conversation([], currentUserContent)));
    expect(result.mandatoryCoreBytes).toBe(MANDATORY_CORE_BUDGET_BYTES);
    expect(result.request.context.at(-1)!.content).toBe(currentUserContent);
  });

  it('fails CLOSED one byte over 64 KiB rather than shrinking hard authority', () => {
    const currentUserContent = 'u'.repeat(MANDATORY_CORE_BUDGET_BYTES - baseGuidanceBytes() + 1);
    expect(() => assembler().assemble(input(conversation([], currentUserContent))))
      .toThrow(IntegratedContextBudgetInvariantError);
  });

  it('never lets optional source pressure alter Mandatory Core', () => {
    const pressured = assembler().assemble(input({
      memoryContext: [{ type: 'GOAL', content: 'g'.repeat(20_000) }],
      humanIntelligence: oversizedHumanIntelligence(),
      hypothesisContext: oversizedHypothesisContext,
    }));
    const bare = assembler().assemble(input());
    expect(pressured.mandatoryCoreBytes).toBe(bare.mandatoryCoreBytes);
    expect(pressured.request.behavioralGuidance).toBe(BEHAVIOR);
    expect(pressured.request.context.at(-1)).toEqual({ role: 'USER', content: CURRENT_USER });
    expect(composeServerGuidance(pressured.request).split('Integrated intelligence authority for this turn:'))
      .toHaveLength(2);
  });

  it('never truncates a current user turn that alone dominates the whole request', () => {
    const currentUserContent = 'u'.repeat(40_000);
    const result = assembler().assemble(input({
      ...conversation(exchange('older question', 'older answer'), currentUserContent),
      memoryContext: [{ type: 'GOAL', content: 'remembered goal' }],
    }));
    expect(result.request.context.at(-1)!.content).toBe(currentUserContent);
    expect(result.request.context.at(-1)!.content.length).toBe(40_000);
  });
});

describe('QIR-004 canonical conversation shape fails closed', () => {
  const rejected: ReadonlyArray<[string, Partial<IntegratedContextAssemblyInput>]> = [
    ['an empty messages array', { messages: [], currentUserContent: CURRENT_USER }],
    ['a non-array messages value', { messages: undefined as never, currentUserContent: CURRENT_USER }],
    ['a null message', { messages: [null as never], currentUserContent: CURRENT_USER }],
    ['a non-object message', { messages: ['USER' as never], currentUserContent: CURRENT_USER }],
    ['an array-shaped message', { messages: [[] as never], currentUserContent: CURRENT_USER }],
    ['an unknown role', { messages: [{ role: 'SYSTEM' as never, content: CURRENT_USER }], currentUserContent: CURRENT_USER }],
    ['a non-string content', { messages: [{ role: 'USER', content: 42 as never }], currentUserContent: CURRENT_USER }],
    ['a final message that is not USER', {
      messages: [{ role: 'USER', content: 'q' }, { role: 'ASSISTANT', content: CURRENT_USER }],
      currentUserContent: CURRENT_USER,
    }],
    ['a current-user content mismatch', {
      messages: [{ role: 'USER', content: 'a different turn' }], currentUserContent: CURRENT_USER,
    }],
    ['a non-string canonical current user content', {
      messages: [{ role: 'USER', content: CURRENT_USER }], currentUserContent: undefined as never,
    }],
    ['an odd historical prefix', {
      messages: [{ role: 'USER', content: 'q' }, { role: 'USER', content: CURRENT_USER }],
      currentUserContent: CURRENT_USER,
    }],
    ['a USER/USER historical pair', {
      messages: [
        { role: 'USER', content: 'q1' }, { role: 'USER', content: 'q2' },
        { role: 'USER', content: CURRENT_USER },
      ],
      currentUserContent: CURRENT_USER,
    }],
    ['an ASSISTANT/USER historical pair', {
      messages: [
        { role: 'ASSISTANT', content: 'a1' }, { role: 'USER', content: 'q1' },
        { role: 'USER', content: CURRENT_USER },
      ],
      currentUserContent: CURRENT_USER,
    }],
    ['an ASSISTANT/ASSISTANT historical pair', {
      messages: [
        { role: 'ASSISTANT', content: 'a1' }, { role: 'ASSISTANT', content: 'a2' },
        { role: 'USER', content: CURRENT_USER },
      ],
      currentUserContent: CURRENT_USER,
    }],
  ];

  it.each(rejected)('rejects %s', (_label, overrides) => {
    expect(() => assembler().assemble(input(overrides))).toThrow(IntegratedContextBudgetInvariantError);
  });

  it('emits no budget telemetry when the conversation shape fails closed', () => {
    const telemetry = telemetryDouble();
    expect(() => assembler(telemetry).assemble(input({ messages: [], currentUserContent: CURRENT_USER })))
      .toThrow(IntegratedContextBudgetInvariantError);
    expect(telemetry.recordContextBudgetSourceDecision).not.toHaveBeenCalled();
    expect(telemetry.recordContextBudgetBytes).not.toHaveBeenCalled();
  });
});

describe('QIR-004 History budget', () => {
  it('retains full history unchanged when it fits 16 KiB', () => {
    const history = [...exchange('q1', 'a1'), ...exchange('q2', 'a2'), ...exchange('q3', 'a3')];
    const result = assembler().assemble(input(conversation(history)));
    expect(result.request.context).toEqual([...history, { role: 'USER', content: CURRENT_USER }]);
    expect(decisionFor(result, 'HISTORY').outcome).toBe('INCLUDED_FULL');
  });

  it('removes the OLDEST whole exchanges first and keeps the newest contiguous ones', () => {
    const history = [
      ...exchange(`oldest-${'o'.repeat(6_000)}`, 'o'.repeat(6_000)),
      ...exchange(`newest-${'n'.repeat(6_000)}`, 'n'.repeat(6_000)),
    ];
    const result = assembler().assemble(input(conversation(history)));
    expect(result.request.context).toEqual([...history.slice(2), { role: 'USER', content: CURRENT_USER }]);
    expect(decisionFor(result, 'HISTORY').outcome).toBe('PARTIALLY_RETAINED');
    expect(decisionFor(result, 'HISTORY').retainedBytes).toBeLessThanOrEqual(HISTORY_BUDGET_BYTES);
  });

  it('never retains half an exchange and never truncates a message', () => {
    const history = [
      ...exchange('o'.repeat(6_000), 'o'.repeat(6_000)),
      ...exchange('m'.repeat(6_000), 'm'.repeat(6_000)),
      ...exchange('n'.repeat(6_000), 'n'.repeat(6_000)),
    ];
    const result = assembler().assemble(input(conversation(history)));
    const retained = result.request.context.slice(0, -1);
    expect(retained.length % 2).toBe(0);
    expect(retained.map(({ role }) => role)).toEqual(['USER', 'ASSISTANT']);
    for (const message of retained) expect(message.content.length).toBe(6_000);
  });

  it('retains ZERO history when the newest exchange alone does not fit, never skipping it for an older smaller one', () => {
    const olderSmall = exchange('tiny question', 'tiny answer');
    const newestOversized = exchange('x'.repeat(9_000), 'y'.repeat(9_000));
    const result = assembler().assemble(input(conversation([...olderSmall, ...newestOversized])));
    expect(result.request.context).toEqual([{ role: 'USER', content: CURRENT_USER }]);
    expect(decisionFor(result, 'HISTORY').outcome).toBe('OMITTED_BUDGET');
    expect(decisionFor(result, 'HISTORY').retainedBytes).toBe(0);
    expect(result.request.context.some(({ content }) => content === 'tiny question')).toBe(false);
  });

  it('never counts the current user turn against the History slice', () => {
    const history = exchange('q'.repeat(8_000), 'a'.repeat(8_000));
    const shortCurrentUser = assembler().assemble(input(conversation(history, 'short')));
    const longCurrentUser = assembler().assemble(input(conversation(history, 'u'.repeat(20_000))));
    expect(decisionFor(shortCurrentUser, 'HISTORY').retainedBytes).toBe(16_000);
    expect(decisionFor(longCurrentUser, 'HISTORY').retainedBytes).toBe(16_000);
    expect(longCurrentUser.request.context).toHaveLength(3);
  });

  it('reports NOT_PRESENT for a first turn with no history at all', () => {
    const result = assembler().assemble(input());
    expect(decisionFor(result, 'HISTORY').outcome).toBe('NOT_PRESENT');
    expect(result.request.context).toEqual([{ role: 'USER', content: CURRENT_USER }]);
  });
});

describe('QIR-004 Memory budget', () => {
  it('retains the full ranked list unchanged when its rendered contribution fits 8 KiB', () => {
    const memoryContext: ModelRouterMemoryContext[] = [
      { type: 'GOAL', content: 'leave work earlier' },
      { type: 'PREFERENCE', content: 'prefers concrete steps' },
    ];
    const result = assembler().assemble(input({ memoryContext }));
    expect(result.request.memoryContext).toBe(memoryContext);
    expect(decisionFor(result, 'MEMORY').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(result, 'MEMORY').retainedBytes).toBe(contributionBytes({ memoryContext }));
  });

  it('retains the longest highest-ranked PREFIX and STOPS at the first over-budget item', () => {
    const memoryContext: ModelRouterMemoryContext[] = [
      { type: 'GOAL', content: 'a'.repeat(3_000) },
      { type: 'GOAL', content: 'b'.repeat(6_000) },
      // Small enough to fit on its own - and therefore exactly the item a
      // first-come pool would wrongly admit after skipping the oversized one.
      { type: 'GOAL', content: 'c' },
    ];
    const result = assembler().assemble(input({ memoryContext }));
    expect(result.request.memoryContext).toEqual([memoryContext[0]]);
    expect(decisionFor(result, 'MEMORY').outcome).toBe('PARTIALLY_RETAINED');
    expect(decisionFor(result, 'MEMORY').retainedBytes).toBe(contributionBytes({ memoryContext: [memoryContext[0]] }));
    expect(decisionFor(result, 'MEMORY').retainedBytes).toBeLessThanOrEqual(MEMORY_BUDGET_BYTES);
  });

  it('never reranks, reorders, splits, or rewrites a Memory item', () => {
    const memoryContext: ModelRouterMemoryContext[] = [
      { type: 'GOAL', content: 'a'.repeat(4_000) },
      { type: 'PREFERENCE', content: 'b'.repeat(30) },
      { type: 'CONSTRAINT', content: 'c'.repeat(20) },
    ];
    const snapshot = JSON.parse(JSON.stringify(memoryContext));
    const result = assembler().assemble(input({ memoryContext }));
    expect(memoryContext).toEqual(snapshot);
    expect(result.request.memoryContext!.map(({ type }) => type))
      .toEqual(memoryContext.slice(0, result.request.memoryContext!.length).map(({ type }) => type));
    for (const item of result.request.memoryContext!) {
      expect(memoryContext.some((original) => original.content === item.content)).toBe(true);
    }
  });

  it('omits Memory entirely when even the first item exceeds the slice', () => {
    const memoryContext: ModelRouterMemoryContext[] = [
      { type: 'GOAL', content: 'a'.repeat(MEMORY_BUDGET_BYTES + 1) },
      { type: 'GOAL', content: 'tiny' },
    ];
    const result = assembler().assemble(input({ memoryContext }));
    expect(result.request.memoryContext).toBeUndefined();
    expect(decisionFor(result, 'MEMORY').outcome).toBe('OMITTED_BUDGET');
    expect(decisionFor(result, 'MEMORY').retainedBytes).toBe(0);
  });

  it('reports NOT_PRESENT for an absent or empty Memory channel and omits the provider field', () => {
    for (const memoryContext of [undefined, [] as ModelRouterMemoryContext[]]) {
      const result = assembler().assemble(input({ memoryContext }));
      expect(result.request.memoryContext).toBeUndefined();
      expect(decisionFor(result, 'MEMORY').outcome).toBe('NOT_PRESENT');
    }
  });
});

describe('QIR-004 atomic Human Intelligence budget', () => {
  it('fits the canonical all-active QHIA-013 envelope, whose incremental footprint is exactly 6427 bytes', () => {
    const humanIntelligence = allActiveHumanIntelligence();
    expect(contributionBytes({ humanIntelligence })).toBe(QHIA_013_ALL_ACTIVE_INCREMENTAL_BYTES);
    const result = assembler().assemble(input({ humanIntelligence }));
    expect(result.request.humanIntelligence).toBe(humanIntelligence);
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE').retainedBytes).toBe(QHIA_013_ALL_ACTIVE_INCREMENTAL_BYTES);
    expect(QHIA_013_ALL_ACTIVE_INCREMENTAL_BYTES).toBeLessThanOrEqual(HUMAN_INTELLIGENCE_BUDGET_BYTES);
  });

  it('omits an oversized envelope ATOMICALLY, trimming no instruction, metric, or Brain signal', () => {
    const humanIntelligence = oversizedHumanIntelligence();
    expect(contributionBytes({ humanIntelligence })).toBeGreaterThan(HUMAN_INTELLIGENCE_BUDGET_BYTES);
    const result = assembler().assemble(input({ humanIntelligence }));
    expect(result.request.humanIntelligence).toBeUndefined();
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE').outcome).toBe('OMITTED_BUDGET');
    const rendered = composeServerGuidance(result.request);
    expect(rendered).not.toContain('<him_reasoning_context>');
    expect(rendered).not.toContain('<him_brain_context>');
    expect(rendered).not.toContain('Human Intelligence below is server-owned support');
  });

  it('never mutates the original envelope when it omits it', () => {
    const humanIntelligence = oversizedHumanIntelligence();
    const snapshot = JSON.parse(JSON.stringify(humanIntelligence));
    assembler().assemble(input({ humanIntelligence }));
    expect(JSON.parse(JSON.stringify(humanIntelligence))).toEqual(snapshot);
  });

  it('reports NOT_PRESENT when no envelope exists', () => {
    const result = assembler().assemble(input());
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE').outcome).toBe('NOT_PRESENT');
    expect(result.request.humanIntelligence).toBeUndefined();
  });
});

describe('QIR-004 atomic Hypothesis + Recommendation package budget', () => {
  it('retains a fitting combined package unchanged, by identity', () => {
    const result = assembler().assemble(input({
      hypothesisContext: smallHypothesisContext, recommendationContext,
    }));
    expect(result.request.hypothesisContext).toBe(smallHypothesisContext);
    expect(result.request.recommendationContext).toBe(recommendationContext);
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').retainedBytes)
      .toBe(contributionBytes({ hypothesisContext: smallHypothesisContext, recommendationContext }));
  });

  it('fails CLOSED when Recommendation is present without its owning Hypothesis', () => {
    expect(() => assembler().assemble(input({ recommendationContext })))
      .toThrow(IntegratedContextBudgetInvariantError);
  });

  it('omits BOTH when the combined package exceeds 24 KiB', () => {
    expect(contributionBytes({ hypothesisContext: oversizedHypothesisContext, recommendationContext }))
      .toBeGreaterThan(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
    const result = assembler().assemble(input({
      hypothesisContext: oversizedHypothesisContext, recommendationContext,
    }));
    expect(result.request.hypothesisContext).toBeUndefined();
    expect(result.request.recommendationContext).toBeUndefined();
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('OMITTED_BUDGET');
    const rendered = composeServerGuidance(result.request);
    expect(rendered).not.toContain('<hypothesis_reasoning_context>');
    expect(rendered).not.toContain('<recommendation_grounding_context>');
  });

  it('never lets Recommendation survive a budget omission of the Hypothesis it is derived from', () => {
    const result = assembler().assemble(input({
      hypothesisContext: oversizedHypothesisContext, recommendationContext,
    }));
    expect(result.request.hypothesisContext).toBeUndefined();
    expect(result.request.recommendationContext).toBeUndefined();
  });

  it('never mutates hypotheses, counts, truncation, assumptions, or Recommendation fields', () => {
    const snapshot = JSON.parse(JSON.stringify({ smallHypothesisContext, recommendationContext }));
    const result = assembler().assemble(input({
      hypothesisContext: smallHypothesisContext, recommendationContext,
    }));
    expect(JSON.parse(JSON.stringify({ smallHypothesisContext, recommendationContext }))).toEqual(snapshot);
    expect(result.request.hypothesisContext!.includedHypothesisCount).toBe(smallHypothesisContext.includedHypothesisCount);
    expect(result.request.hypothesisContext!.candidateHypothesisCount).toBe(smallHypothesisContext.candidateHypothesisCount);
    expect(result.request.hypothesisContext!.truncated).toBe(smallHypothesisContext.truncated);
    expect(result.request.hypothesisContext!.hypotheses).toEqual(smallHypothesisContext.hypotheses);
    expect(result.request.recommendationContext).toEqual(recommendationContext);
  });

  it('budgets a forward-compatible Hypothesis-only package without ever deriving Recommendation', () => {
    const result = assembler().assemble(input({ hypothesisContext: smallHypothesisContext }));
    expect(result.request.hypothesisContext).toBe(smallHypothesisContext);
    expect(result.request.recommendationContext).toBeUndefined();
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').retainedBytes)
      .toBe(contributionBytes({ hypothesisContext: smallHypothesisContext }));
  });

  it('reports NOT_PRESENT when neither Hypothesis nor Recommendation exists', () => {
    const result = assembler().assemble(input());
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('NOT_PRESENT');
  });
});

describe('QIR-004 source isolation: budget slices are resource isolation, never truth ranking', () => {
  const memoryContext: ModelRouterMemoryContext[] = [{ type: 'GOAL', content: 'leave work earlier' }];
  const oversizedHistory = [
    ...exchange('o'.repeat(9_000), 'o'.repeat(9_000)),
    ...exchange('n'.repeat(9_000), 'n'.repeat(9_000)),
  ];
  const oversizedMemory: ModelRouterMemoryContext[] = [{ type: 'GOAL', content: 'm'.repeat(MEMORY_BUDGET_BYTES + 1) }];

  it('an oversized History cannot consume the Memory slice', () => {
    const isolated = assembler().assemble(input({ ...conversation(oversizedHistory), memoryContext }));
    const alone = assembler().assemble(input({ memoryContext }));
    expect(decisionFor(isolated, 'MEMORY').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(isolated, 'MEMORY').retainedBytes).toBe(decisionFor(alone, 'MEMORY').retainedBytes);
  });

  it('an oversized Memory cannot consume the Human Intelligence slice', () => {
    const humanIntelligence = allActiveHumanIntelligence();
    const isolated = assembler().assemble(input({ memoryContext: oversizedMemory, humanIntelligence }));
    expect(decisionFor(isolated, 'MEMORY').outcome).toBe('OMITTED_BUDGET');
    expect(decisionFor(isolated, 'HUMAN_INTELLIGENCE').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(isolated, 'HUMAN_INTELLIGENCE').retainedBytes).toBe(QHIA_013_ALL_ACTIVE_INCREMENTAL_BYTES);
  });

  it('an oversized Human Intelligence cannot consume the Hypothesis/Recommendation slice', () => {
    const isolated = assembler().assemble(input({
      humanIntelligence: oversizedHumanIntelligence(),
      hypothesisContext: smallHypothesisContext, recommendationContext,
    }));
    expect(decisionFor(isolated, 'HUMAN_INTELLIGENCE').outcome).toBe('OMITTED_BUDGET');
    expect(decisionFor(isolated, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('INCLUDED_FULL');
  });

  it('an oversized Hypothesis package cannot evict History, Memory, or Human Intelligence', () => {
    const history = exchange('q1', 'a1');
    const humanIntelligence = allActiveHumanIntelligence();
    const isolated = assembler().assemble(input({
      ...conversation(history), memoryContext, humanIntelligence,
      hypothesisContext: oversizedHypothesisContext, recommendationContext,
    }));
    expect(decisionFor(isolated, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('OMITTED_BUDGET');
    expect(decisionFor(isolated, 'HISTORY').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(isolated, 'MEMORY').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(isolated, 'HUMAN_INTELLIGENCE').outcome).toBe('INCLUDED_FULL');
    expect(isolated.request.context).toEqual([...history, { role: 'USER', content: CURRENT_USER }]);
  });

  it('an ABSENT Memory does not enlarge the Hypothesis/Recommendation budget', () => {
    const withoutMemory = assembler().assemble(input({
      hypothesisContext: oversizedHypothesisContext, recommendationContext,
    }));
    const withMemory = assembler().assemble(input({
      memoryContext, hypothesisContext: oversizedHypothesisContext, recommendationContext,
    }));
    expect(decisionFor(withoutMemory, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('OMITTED_BUDGET');
    expect(decisionFor(withMemory, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('OMITTED_BUDGET');
  });

  it('an ABSENT Human Intelligence does not enlarge the History budget', () => {
    const history = [
      ...exchange('o'.repeat(6_000), 'o'.repeat(6_000)),
      ...exchange('n'.repeat(6_000), 'n'.repeat(6_000)),
    ];
    const withoutHumanIntelligence = assembler().assemble(input(conversation(history)));
    const withHumanIntelligence = assembler().assemble(input({
      ...conversation(history), humanIntelligence: allActiveHumanIntelligence(),
    }));
    expect(decisionFor(withoutHumanIntelligence, 'HISTORY').retainedBytes)
      .toBe(decisionFor(withHumanIntelligence, 'HISTORY').retainedBytes);
    expect(decisionFor(withoutHumanIntelligence, 'HISTORY').outcome).toBe('PARTIALLY_RETAINED');
  });

  it('unused Mandatory Core capacity does not expand any optional slice', () => {
    const oversizedMemoryList: ModelRouterMemoryContext[] = [
      { type: 'GOAL', content: 'a'.repeat(3_000) },
      { type: 'GOAL', content: 'b'.repeat(6_000) },
    ];
    const tinyCore = assembler().assemble(input({ memoryContext: oversizedMemoryList }));
    const largeCore = assembler().assemble(input({
      ...conversation([], 'u'.repeat(30_000)), memoryContext: oversizedMemoryList,
    }));
    expect(decisionFor(tinyCore, 'MEMORY').outcome).toBe('PARTIALLY_RETAINED');
    expect(decisionFor(largeCore, 'MEMORY').outcome).toBe('PARTIALLY_RETAINED');
    expect(decisionFor(tinyCore, 'MEMORY').retainedBytes).toBe(decisionFor(largeCore, 'MEMORY').retainedBytes);
    expect(tinyCore.request.memoryContext).toEqual(largeCore.request.memoryContext);
  });

  it('spends the QIR-006 Question slice only on Question: a maximally pressured all-source turn stays inside the unchanged 128 KiB ceiling', () => {
    const result = assembler().assemble(input({
      ...conversation([
        ...exchange('o'.repeat(9_000), 'o'.repeat(9_000)),
        ...exchange('n'.repeat(8_000), 'n'.repeat(8_000)),
      ], 'u'.repeat(30_000)),
      safetyGuidance: 's'.repeat(2_000),
      memoryContext: [{ type: 'GOAL', content: 'g'.repeat(4_000) }],
      humanIntelligence: allActiveHumanIntelligence(),
      hypothesisContext: hypothesisContext(Array.from({ length: 8 }, (_, index) => `${'h'.repeat(2_000)}-${index}`)),
      recommendationContext,
      questionContext,
    }));
    for (const decision of result.decisions) expect(decision.outcome).not.toBe('NOT_PRESENT');
    // Non-vacuity: this really is a heavily loaded turn, not an empty one.
    expect(result.finalTextBytes).toBeGreaterThan(60_000);
    expect(decisionFor(result, 'QUESTION').retainedBytes).toBeLessThanOrEqual(QUESTION_BUDGET_BYTES);
    expect(result.finalTextBytes).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES);
  });
});

describe('QIR-004 global hard ceiling', () => {
  it('keeps every included source inside its own exact slice and the total inside 128 KiB', () => {
    const result = assembler().assemble(input({
      ...conversation([
        ...exchange('o'.repeat(9_000), 'o'.repeat(9_000)),
        ...exchange('n'.repeat(8_000), 'n'.repeat(8_000)),
      ], 'u'.repeat(20_000)),
      memoryContext: [{ type: 'GOAL', content: 'g'.repeat(4_000) }],
      humanIntelligence: allActiveHumanIntelligence(),
      hypothesisContext: smallHypothesisContext,
      recommendationContext,
      questionContext,
    }));
    expect(result.mandatoryCoreBytes).toBeLessThanOrEqual(MANDATORY_CORE_BUDGET_BYTES);
    expect(decisionFor(result, 'HISTORY').retainedBytes).toBeLessThanOrEqual(HISTORY_BUDGET_BYTES);
    expect(decisionFor(result, 'MEMORY').retainedBytes).toBeLessThanOrEqual(MEMORY_BUDGET_BYTES);
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE').retainedBytes).toBeLessThanOrEqual(HUMAN_INTELLIGENCE_BUDGET_BYTES);
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').retainedBytes)
      .toBeLessThanOrEqual(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
    expect(decisionFor(result, 'QUESTION').retainedBytes).toBeLessThanOrEqual(QUESTION_BUDGET_BYTES);
    expect(result.finalTextBytes).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES);
  });

  it('fails CLOSED - never trimming Mandatory Core - when the guidance renderer stops being additive', () => {
    // The accounting identity can only break if guidance rendering becomes
    // cross-source / non-additive, so the proof simulates exactly that at the
    // one seam the guard watches: the FINAL rendered request, identified by the
    // fact that it is the only rendering carrying BOTH source containers.
    const service = assembler();
    const original = Object.getOwnPropertyDescriptor(Buffer, 'byteLength')!;
    const nonAdditive = (value: string, encoding: BufferEncoding): number => original.value(value, encoding)
      + (typeof value === 'string'
        && value.includes('<user_memory_context>')
        && value.includes('<hypothesis_reasoning_context>') ? 1 : 0);
    const request = input({
      memoryContext: [{ type: 'GOAL', content: 'leave work earlier' }],
      hypothesisContext: smallHypothesisContext,
    });
    // Non-vacuity: the identical fixture assembles cleanly with the real,
    // additive renderer.
    expect(() => service.assemble(request)).not.toThrow();
    Object.defineProperty(Buffer, 'byteLength', { configurable: true, value: nonAdditive });
    try {
      expect(() => service.assemble(request)).toThrow(IntegratedContextBudgetInvariantError);
    } finally {
      Object.defineProperty(Buffer, 'byteLength', original);
    }
  });
});

describe('QIR-004 bounded fail-soft telemetry', () => {
  it('emits exactly one finite source decision per source and byte VALUES, never byte labels', () => {
    const telemetry = telemetryDouble();
    const result = assembler(telemetry).assemble(input({
      ...conversation(exchange('q1', 'a1')),
      memoryContext: [{ type: 'GOAL', content: 'leave work earlier' }],
      humanIntelligence: allActiveHumanIntelligence(),
      hypothesisContext: smallHypothesisContext,
      recommendationContext,
      questionContext,
    }));
    expect(telemetry.recordContextBudgetSourceDecision.mock.calls.map(([source]) => source))
      .toEqual(['HISTORY', 'MEMORY', 'HUMAN_INTELLIGENCE', 'HYPOTHESIS_RECOMMENDATION', 'QUESTION']);
    for (const [, outcome, path] of telemetry.recordContextBudgetSourceDecision.mock.calls) {
      expect(['NOT_PRESENT', 'INCLUDED_FULL', 'PARTIALLY_RETAINED', 'OMITTED_BUDGET']).toContain(outcome);
      expect(path).toBe('FAST');
    }
    const byteCalls = telemetry.recordContextBudgetBytes.mock.calls;
    expect(byteCalls[0]).toEqual(['MANDATORY_CORE', 'RETAINED', 'FAST', result.mandatoryCoreBytes]);
    expect(byteCalls.at(-1)).toEqual(['FINAL_TOTAL', 'FINAL', 'FAST', result.finalTextBytes]);
    for (const [component, measurement, path, bytes] of byteCalls) {
      expect(['MANDATORY_CORE', 'HISTORY', 'MEMORY', 'HUMAN_INTELLIGENCE', 'HYPOTHESIS_RECOMMENDATION', 'QUESTION', 'FINAL_TOTAL'])
        .toContain(component);
      expect(['OFFERED', 'RETAINED', 'FINAL']).toContain(measurement);
      expect(path).toBe('FAST');
      expect(typeof bytes).toBe('number');
      expect(Number.isSafeInteger(bytes)).toBe(true);
    }
  });

  // QIR-004 Fix 01: the ATOMIC sources are whole-source-or-nothing in v1, so
  // the assembler can never produce a PARTIALLY_RETAINED decision for them.
  // The telemetry pair gate rejects that combination; this proves the producer
  // never even offers it, across every present/fitting/oversized state.
  it('never produces PARTIALLY_RETAINED for an atomic source', () => {
    const oversizedMemory: ModelRouterMemoryContext[] = [
      { type: 'GOAL', content: 'a'.repeat(3_000) },
      { type: 'GOAL', content: 'b'.repeat(6_000) },
    ];
    const cases: ReadonlyArray<Partial<IntegratedContextAssemblyInput>> = [
      {},
      { humanIntelligence: allActiveHumanIntelligence() },
      { humanIntelligence: oversizedHumanIntelligence() },
      { hypothesisContext: smallHypothesisContext, recommendationContext },
      { hypothesisContext: oversizedHypothesisContext, recommendationContext },
      { hypothesisContext: smallHypothesisContext },
      { questionContext },
      { questionContext: oversizedQuestionContext },
      {
        ...conversation([...exchange('o'.repeat(6_000), 'o'.repeat(6_000)), ...exchange('n'.repeat(6_000), 'n'.repeat(6_000))]),
        memoryContext: oversizedMemory,
        humanIntelligence: oversizedHumanIntelligence(),
        hypothesisContext: oversizedHypothesisContext,
        recommendationContext,
        questionContext: oversizedQuestionContext,
      },
    ];
    const seen = new Set<string>();
    for (const overrides of cases) {
      const result = assembler().assemble(input(overrides));
      for (const decision of result.decisions) {
        seen.add(`${decision.source}:${decision.outcome}`);
        if (decision.source === 'HUMAN_INTELLIGENCE' || decision.source === 'HYPOTHESIS_RECOMMENDATION' || decision.source === 'QUESTION') {
          expect(decision.outcome).not.toBe('PARTIALLY_RETAINED');
          expect(['NOT_PRESENT', 'INCLUDED_FULL', 'OMITTED_BUDGET']).toContain(decision.outcome);
        }
      }
    }
    // Non-vacuity: the matrix really did exercise every atomic outcome, and the
    // prefix-retainable sources really do reach PARTIALLY_RETAINED.
    for (const pair of [
      'HUMAN_INTELLIGENCE:NOT_PRESENT', 'HUMAN_INTELLIGENCE:INCLUDED_FULL', 'HUMAN_INTELLIGENCE:OMITTED_BUDGET',
      'HYPOTHESIS_RECOMMENDATION:NOT_PRESENT', 'HYPOTHESIS_RECOMMENDATION:INCLUDED_FULL', 'HYPOTHESIS_RECOMMENDATION:OMITTED_BUDGET',
      'QUESTION:NOT_PRESENT', 'QUESTION:INCLUDED_FULL', 'QUESTION:OMITTED_BUDGET',
      'HISTORY:PARTIALLY_RETAINED', 'MEMORY:PARTIALLY_RETAINED',
    ]) expect(seen).toContain(pair);
  });

  it('emits no content, identifier, or raw source data', () => {
    const telemetry = telemetryDouble();
    assembler(telemetry).assemble(input({
      ...conversation(exchange('a private question', 'a private answer'), 'a private current turn'),
      memoryContext: [{ type: 'GOAL', content: 'a private memory' }],
    }));
    const emitted = JSON.stringify([
      telemetry.recordContextBudgetSourceDecision.mock.calls,
      telemetry.recordContextBudgetBytes.mock.calls,
    ]);
    for (const secret of ['private', SESSION_CONTEXT_ID, 'GOAL']) expect(emitted).not.toContain(secret);
  });

  it('cannot alter the assembly when it throws', () => {
    const throwing = {
      recordContextBudgetSourceDecision: jest.fn(() => { throw new Error('telemetry exploded'); }),
      recordContextBudgetBytes: jest.fn(() => { throw new Error('telemetry exploded'); }),
    };
    const withTelemetry = assembler(throwing).assemble(input(conversation(exchange('q1', 'a1'))));
    const withoutTelemetry = assembler().assemble(input(conversation(exchange('q1', 'a1'))));
    expect(withTelemetry.request).toEqual(withoutTelemetry.request);
    expect(withTelemetry.finalTextBytes).toBe(withoutTelemetry.finalTextBytes);
  });
});

describe('QIR-004 carries execution semantics it does not own', () => {
  it('passes task, path, complexity, latency budget, cost budget, safety level, locale, and modality through unchanged', () => {
    for (const [path, complexity, latencyBudgetMs] of [['FAST', 'LOW', 3_000], ['DEEP', 'HIGH', 10_000]] as const) {
      const result = assembler().assemble(input({ path, complexity, latencyBudgetMs }));
      expect(result.request.task).toBe('CONVERSATIONAL_RESPONSE');
      expect(result.request.path).toBe(path);
      expect(result.request.complexity).toBe(complexity);
      expect(result.request.latencyBudgetMs).toBe(latencyBudgetMs);
      expect(result.request.costBudget).toBe('LOW');
      expect(result.request.safetyLevel).toBe('STANDARD');
      expect(result.request.locale).toBe('und');
      expect(result.request.modality).toBe('TEXT');
    }
  });
});

describe('QIR-006 atomic Question slice', () => {
  it('includes the whole sanitized Question package by identity when its rendered contribution fits the exact 8 KiB slice', () => {
    const result = assembler().assemble(input({ questionContext }));
    const decision = decisionFor(result, 'QUESTION');
    expect(result.request.questionContext).toBe(questionContext);
    expect(decision.outcome).toBe('INCLUDED_FULL');
    expect(decision.offeredBytes).toBe(contributionBytes({ questionContext }));
    expect(decision.retainedBytes).toBe(decision.offeredBytes);
    expect(decision.retainedBytes).toBeLessThanOrEqual(QUESTION_BUDGET_BYTES);
    expect(composeServerGuidance(result.request)).toContain('<question_context>');
    // The accounting identity holds with the Question slice participating.
    expect(result.finalTextBytes).toBe(result.mandatoryCoreBytes
      + result.decisions.reduce((total, entry) => total + entry.retainedBytes, 0));
  });

  it('omits an oversized sanitized Question package ATOMICALLY: never truncated, never semantically altered', () => {
    const result = assembler().assemble(input({ questionContext: oversizedQuestionContext }));
    const decision = decisionFor(result, 'QUESTION');
    expect(decision.outcome).toBe('OMITTED_BUDGET');
    expect(decision.offeredBytes).toBeGreaterThan(QUESTION_BUDGET_BYTES);
    expect(decision.retainedBytes).toBe(0);
    expect(result.request.questionContext).toBeUndefined();
    expect(composeServerGuidance(result.request)).not.toContain('<question_context>');
    // The original package is never mutated to make it fit.
    expect(oversizedQuestionContext.informationObjective).toBe('q'.repeat(9_000));
  });

  it('records NOT_PRESENT and renders nothing when no formal Question opportunity was selected', () => {
    const result = assembler().assemble(input());
    const decision = decisionFor(result, 'QUESTION');
    // QIR-004 A3: the decision also carries its admission unit (estimated tokens); still nothing offered, nothing kept.
    expect(decision).toEqual({ source: 'QUESTION', outcome: 'NOT_PRESENT', offeredBytes: 0, retainedBytes: 0, offeredTokens: 0, retainedTokens: 0 });
    expect(result.request.questionContext).toBeUndefined();
    expect(composeServerGuidance(result.request)).not.toContain('<question_context>');
  });

  it('never lets Question borrow another slice and never lets another source reach the Question slice', () => {
    // An oversized Question is omitted even when every other slice is empty:
    // unused Memory/History/Hypothesis capacity never enlarges the Question
    // slice.
    const idleOthers = assembler().assemble(input({ questionContext: oversizedQuestionContext }));
    expect(decisionFor(idleOthers, 'QUESTION').outcome).toBe('OMITTED_BUDGET');
    // A fitting Question is included whole even under maximal pressure from
    // every other source: no other source can consume the Question slice.
    const pressured = assembler().assemble(input({
      ...conversation([...exchange('o'.repeat(9_000), 'o'.repeat(9_000))], 'u'.repeat(30_000)),
      memoryContext: [{ type: 'GOAL', content: 'g'.repeat(9_000) }],
      humanIntelligence: oversizedHumanIntelligence(),
      hypothesisContext: oversizedHypothesisContext,
      questionContext,
    }));
    expect(decisionFor(pressured, 'QUESTION').outcome).toBe('INCLUDED_FULL');
    expect(pressured.request.questionContext).toBe(questionContext);
    // And an ABSENT Question donates its slice to nobody: the other decisions
    // are byte-identical with and without a present Question.
    const withoutQuestion = assembler().assemble(input({
      memoryContext: [{ type: 'GOAL', content: 'g'.repeat(9_000) }],
    }));
    const withQuestion = assembler().assemble(input({
      memoryContext: [{ type: 'GOAL', content: 'g'.repeat(9_000) }],
      questionContext,
    }));
    expect(decisionFor(withoutQuestion, 'MEMORY').retainedBytes)
      .toBe(decisionFor(withQuestion, 'MEMORY').retainedBytes);
    expect(decisionFor(withoutQuestion, 'MEMORY').outcome).toBe('OMITTED_BUDGET');
  });

  it('accepts a Question package at EXACTLY the 8 KiB slice and omits it one byte over', () => {
    // Grow the objective until the ACTUAL rendered incremental contribution
    // lands exactly on the slice boundary, then push it one byte over.
    const contributionFor = (objective: string): number =>
      contributionBytes({ questionContext: { ...questionContext, informationObjective: objective } });
    const overhead = contributionFor('');
    const exactObjective = 'q'.repeat(QUESTION_BUDGET_BYTES - overhead);
    expect(contributionFor(exactObjective)).toBe(QUESTION_BUDGET_BYTES);
    const exact = assembler().assemble(input({ questionContext: { ...questionContext, informationObjective: exactObjective } }));
    expect(decisionFor(exact, 'QUESTION').outcome).toBe('INCLUDED_FULL');
    expect(decisionFor(exact, 'QUESTION').retainedBytes).toBe(QUESTION_BUDGET_BYTES);
    const oneOver = assembler().assemble(input({ questionContext: { ...questionContext, informationObjective: `${exactObjective}q` } }));
    expect(decisionFor(oneOver, 'QUESTION').outcome).toBe('OMITTED_BUDGET');
    expect(oneOver.request.questionContext).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// QIR-004 AMENDMENT A3 - the token-measured admission (CROSS-TOPIC-KNOWLEDGE-
// LINKS-01, QAN-BL-INTEL-11; the Product Owner's decision, 2026-12-05).
// Deterministic pure fixtures; the estimator is the production one; no provider
// count, no network.
// ---------------------------------------------------------------------------
describe('QIR-004 Amendment A3 - token-measured admission of the full serialized request', () => {
  const units = inputTokenUnits;
  const tokensOfSerialized = (result: IntegratedContextAssemblyResult): number => estimateSerializedRequestTokens({
    instructions: composeServerGuidance(result.request), messages: result.request.context.map((message) => message.content),
  });

  it('declares the token slices as the frozen byte slices divided by 4, partitioning the 32,768-token input ceiling', () => {
    expect([MANDATORY_CORE_BUDGET_TOKENS, HISTORY_BUDGET_TOKENS, MEMORY_BUDGET_TOKENS, HUMAN_INTELLIGENCE_BUDGET_TOKENS, HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS, QUESTION_BUDGET_TOKENS])
      .toEqual([16384, 4096, 2048, 2048, 6144, 2048]);
    expect(GLOBAL_MODEL_INPUT_TOKEN_BUDGET).toBe(32768);
    expect(MANDATORY_CORE_BUDGET_TOKENS + HISTORY_BUDGET_TOKENS + MEMORY_BUDGET_TOKENS + HUMAN_INTELLIGENCE_BUDGET_TOKENS
      + HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS + QUESTION_BUDGET_TOKENS).toBe(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
    for (const [bytes, tokens] of [
      [GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES, GLOBAL_MODEL_INPUT_TOKEN_BUDGET], [MANDATORY_CORE_BUDGET_BYTES, MANDATORY_CORE_BUDGET_TOKENS],
      [HISTORY_BUDGET_BYTES, HISTORY_BUDGET_TOKENS], [MEMORY_BUDGET_BYTES, MEMORY_BUDGET_TOKENS],
      [HUMAN_INTELLIGENCE_BUDGET_BYTES, HUMAN_INTELLIGENCE_BUDGET_TOKENS], [HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES, HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS],
      [QUESTION_BUDGET_BYTES, QUESTION_BUDGET_TOKENS],
    ]) expect(bytes).toBe(RESOURCE_BYTES_PER_BUDGET_TOKEN * tokens);
  });

  it('reserves at least every configured reply router\'s output and reasoning cap, per path, under one request ceiling', () => {
    for (const path of ['FAST', 'DEEP'] as const) {
      for (const effort of OPENAI_REASONING_EFFORTS) {
        expect(openAIMaxOutputTokens(OPENAI_MAX_OUTPUT_TOKENS[path], effort)).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS[path]);
      }
      expect(DEEPSEEK_MAX_OUTPUT_TOKENS[path]).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS[path]);
    }
    // The live call assembles on FAST; its cap, even with its effort raised above none, is within FAST's reserve.
    for (const effort of OPENAI_REASONING_EFFORTS) {
      expect(openAIMaxOutputTokens(OPENAI_LIVE_CALL.maxOutputTokens, effort)).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS.FAST);
    }
    expect(DEEPSEEK_LIVE_CALL.maxOutputTokens).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS.FAST);
    expect(MODEL_OUTPUT_RESERVE_TOKENS).toEqual({ FAST: 1024 + 25_000, DEEP: 2800 + 25_000 });
    expect(MODEL_REQUEST_TOKEN_CEILING).toBe(GLOBAL_MODEL_INPUT_TOKEN_BUDGET + MODEL_OUTPUT_RESERVE_TOKENS.DEEP);
    const deep = assembler().assemble(input({ path: 'DEEP', complexity: 'HIGH' }));
    expect(deep.outputReserveTokens).toBe(27_800);
    expect(deep.finalRequestTokens).toBe(deep.finalInputTokens + 27_800);
  });

  it('measures the FULL serialized request - instructions, every message with its role framing, the reply priming - exactly', () => {
    const result = assembler().assemble(input({
      ...conversation([...exchange('مرحبا، عامل إيه؟', 'تمام الحمد لله'), ...exchange('and you?', 'all good')], 'كمّل'),
      memoryContext: [{ type: 'GOAL', content: 'يتعلم الألمانية لمنحة دراسية' }],
      humanIntelligence: allActiveHumanIntelligence(), hypothesisContext: smallHypothesisContext, recommendationContext, questionContext,
    }));
    expect(result.finalInputTokens).toBe(tokensOfSerialized(result));
    // The per-source tokens reconcile with the whole (each rounded up, so their sum is never below it).
    const parts = result.mandatoryCoreTokens + result.decisions.reduce((total, decision) => total + decision.retainedTokens, 0);
    expect(parts).toBeGreaterThanOrEqual(result.finalInputTokens);
    expect(parts - result.finalInputTokens).toBeLessThan(result.decisions.length + 1);
    // Mandatory Core = instructions + current user message, each framed, + the priming.
    expect(result.mandatoryCoreTokens).toBe(tokensFromUnits(REQUEST_OVERHEAD_TOKEN_UNITS + 2 * MESSAGE_OVERHEAD_TOKEN_UNITS
      + units(composeServerGuidance({ behavioralGuidance: BEHAVIOR })) + units('كمّل')));
    expect(decisionFor(result, 'HISTORY').retainedTokens).toBe(tokensFromUnits(4 * MESSAGE_OVERHEAD_TOKEN_UNITS
      + units('مرحبا، عامل إيه؟') + units('تمام الحمد لله') + units('and you?') + units('all good')));
    for (const decision of result.decisions.filter((d) => d.outcome !== 'NOT_PRESENT')) expect(decision.retainedTokens).toBeGreaterThan(0);
  });

  it('admits by tokens: an Arabic and an English history of equal estimated tokens keep exactly the same exchanges', () => {
    // Each Arabic exchange weighs exactly what each English exchange weighs (the English side lengthened with Latin
    // letters, 19 units, and spaces, 25 units), and both histories overflow the 4,096-token slice.
    const arabic = 'رحت الشغل بدري النهارده والمدير طلب مني أخلص التقرير قبل الضهر وأنا لسه ما خلصتش الجزء الأول منه خالص';
    const base = 'I went to work early today and my manager asked me to finish the report before noon';
    let english = '';
    for (let x = 0; x < 25 && english === ''; x += 1) {
      const rest = units(arabic) - units(base) - 19 * x;
      if (rest >= 0 && rest % 25 === 0) english = base.replace(' ', ' '.repeat(1 + rest / 25)) + 's'.repeat(x);
    }
    expect(units(english)).toBe(units(arabic));
    const history = (text: string) => Array.from({ length: 80 }, (_, i) => exchange(`${text} ${i % 10}`, `${text} ${(i + 1) % 10}`)).flat();
    const ar = assembler().assemble(input(conversation(history(arabic))));
    const en = assembler().assemble(input(conversation(history(english))));
    expect(decisionFor(ar, 'HISTORY').outcome).toBe('PARTIALLY_RETAINED');
    expect(ar.request.context.length).toBe(en.request.context.length);
    expect(decisionFor(ar, 'HISTORY').retainedTokens).toBe(decisionFor(en, 'HISTORY').retainedTokens);
    expect(decisionFor(ar, 'HISTORY').limitedBy).toBe('TOKEN_BUDGET');
    expect(decisionFor(en, 'HISTORY').limitedBy).toBe('TOKEN_BUDGET');
    // Equal tokens, unequal bytes: a byte rule would have decided these two differently.
    expect(decisionFor(ar, 'HISTORY').retainedBytes).not.toBe(decisionFor(en, 'HISTORY').retainedBytes);
  });

  it('the byte ceiling never decides text without Latin letters (the estimator floor); only Latin-heavy text can reach it', () => {
    // A floor proof over every class but a Latin letter: estimate >= bytes / 4.
    for (const sample of ['قنديل', 'أخيرًا ، ؟', '١٢٣ 456', '😂 ✓ 漢字', '{"a":[1,2]}', '\n\t ', 'ﻻ ﷲ']) {
      expect(units(sample)).toBeGreaterThanOrEqual(25 * utf8(sample));
    }
    // Arabic memory that overflows: the TOKEN slice decides, inside the byte ceiling.
    const arabicMemory: ModelRouterMemoryContext[] = Array.from({ length: 60 }, (_, i) => ({ type: 'PERSONAL_FACT', content: `${'ساكن في حي هادئ قريب من الشغل '.repeat(4)}${i}`, about: 'USER' }));
    const ar = assembler().assemble(input({ memoryContext: arabicMemory }));
    expect(decisionFor(ar, 'MEMORY')).toMatchObject({ outcome: 'PARTIALLY_RETAINED', limitedBy: 'TOKEN_BUDGET' });
    expect(decisionFor(ar, 'MEMORY').retainedBytes).toBeLessThanOrEqual(MEMORY_BUDGET_BYTES);
    // Latin letters with no spaces are the only text dense enough in bytes to reach the byte ceiling first.
    const latinMemory: ModelRouterMemoryContext[] = Array.from({ length: 60 }, (_, i) => ({ type: 'PERSONAL_FACT', content: `${'x'.repeat(400)}${i}` }));
    const latin = assembler().assemble(input({ memoryContext: latinMemory }));
    expect(decisionFor(latin, 'MEMORY')).toMatchObject({ outcome: 'PARTIALLY_RETAINED', limitedBy: 'BYTE_RESOURCE_CEILING' });
    expect(decisionFor(latin, 'MEMORY').retainedTokens).toBeLessThan(MEMORY_BUDGET_TOKENS);
  });

  it('keeps every atomic source atomic under tokens: over its token slice the whole source is omitted (TOKEN_BUDGET)', () => {
    const arabicReadings = hypothesisContext(Array.from({ length: 40 }, (_, i) => `${'قراءة عن العلاقة بين الشغل والضغط '.repeat(8)}${i}`));
    const result = assembler().assemble(input({ hypothesisContext: arabicReadings, recommendationContext }));
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION')).toMatchObject({ outcome: 'OMITTED_BUDGET', retainedTokens: 0, limitedBy: 'TOKEN_BUDGET' });
    expect(decisionFor(result, 'HYPOTHESIS_RECOMMENDATION').offeredTokens).toBeGreaterThan(HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
    expect(result.request.hypothesisContext).toBeUndefined();
    expect(result.request.recommendationContext).toBeUndefined();
  });

  it('fails CLOSED when Mandatory Core exceeds its token slice, without trimming the current user turn', () => {
    // 30,000 Arabic letters: 60,000 bytes is inside the v1 64 KiB, but 16,500 estimated tokens is over 16,384.
    const current = 'ق'.repeat(30_000);
    expect(utf8(current)).toBeLessThan(MANDATORY_CORE_BUDGET_BYTES - baseGuidanceBytes());
    expect(() => assembler().assemble(input(conversation([], current)))).toThrow(IntegratedContextBudgetInvariantError);
  });

  // The four cases the Product Owner named. Each records what was admitted and omitted, in estimated tokens; the cost
  // and latency read-outs are in the amendment (A3 section A3.7), from these numbers.
  // MIXED alternates an Arabic and an English statement (structure keys stay English JSON); ARABIC is Arabic statements only.
  type KnowledgeScript = 'MIXED' | 'ARABIC';
  const knowledgeItem = (i: number, script: KnowledgeScript): HypothesisReasoningItem => ({
    ...hypothesisItem(script === 'ARABIC' || i % 2 === 0
      ? `يبدو أن ضغط الشغل يزيد لما المدير يغيّر المواعيد في آخر لحظة، وده بيأثر على النوم وعلى المزاج طول الأسبوع ${i}`
      : `The user seems to plan better when the week starts with one fixed priority and a short written list ${i}`),
    assumptions: ['المواعيد بتتغير من غير إنذار'],
    disconfirmingConditions: [script === 'ARABIC' ? 'يحكي عن أسبوع هادي رغم تغيير المواعيد' : 'the user reports a calm week despite changes'],
  });
  // The Adaptive Knowledge Context rule exactly as hypothesis-reasoning-context.service applies it: spend the slice's
  // estimated tokens item by item on the rendered package, fixed part first, under the byte RESOURCE ceiling too, and stop
  // at the first item that does not fit - no count. `stoppedBy` records which limit stopped it (evidence only).
  const akcStops: Record<string, 'TOKEN_BUDGET' | 'BYTE_RESOURCE_CEILING' | 'ALL_FIT'> = {};
  const builtKnowledge = (available: number, script: KnowledgeScript = 'MIXED'): HypothesisReasoningContext => {
    const envelope: HypothesisReasoningContext = { ...hypothesisContext([]), candidateHypothesisCount: available, includedHypothesisCount: available, truncated: false };
    let usedUnits = hypothesisRecommendationFixedTokenUnits(envelope);
    let usedBytes = hypothesisRecommendationFixedBytes(envelope);
    let stoppedBy: (typeof akcStops)[string] = 'ALL_FIT';
    const items: HypothesisReasoningItem[] = [];
    for (let i = 0; i < available; i += 1) {
      const item = knowledgeItem(i, script);
      const itemUnits = hypothesisContextItemTokenUnits(item);
      const itemBytes = hypothesisContextItemBytes(item);
      if (usedUnits + itemUnits > HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS * INPUT_TOKEN_ESTIMATE_SCALE) { stoppedBy = 'TOKEN_BUDGET'; break; }
      if (usedBytes + itemBytes > HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES) { stoppedBy = 'BYTE_RESOURCE_CEILING'; break; }
      items.push(item); usedUnits += itemUnits; usedBytes += itemBytes;
    }
    akcStops[`${available}:${script}`] = stoppedBy;
    return { ...envelope, includedHypothesisCount: items.length, truncated: items.length < available, hypotheses: items };
  };
  const arabicTurn = (i: number) => exchange(`النهارده كان يوم طويل في الشغل والمدير غيّر ميعاد الاجتماع تاني ${i}`, `يبدو إن تغيير المواعيد بيضغطك، إيه أكتر حاجة تعباك فيه؟ ${i}`);
  const cases = {
    SIMPLE: () => input(conversation([], 'صباح الخير يا قنديل')),
    COMPLEX: () => input({
      path: 'DEEP', complexity: 'HIGH',
      ...conversation([...arabicTurn(1), ...exchange('Can you help me plan my week?', 'Sure. What is the one thing that has to get done?'), ...arabicTurn(2), ...arabicTurn(3)], 'طب أبدأ بإيه؟'),
      memoryContext: Array.from({ length: 10 }, (_, i): ModelRouterMemoryContext => ({ type: 'PERSONAL_FACT', content: i % 2 ? 'He commutes ninety minutes each way' : 'يتعلم الألمانية لمنحة دراسية', about: 'USER', tier: 'CORE' })),
      humanIntelligence: allActiveHumanIntelligence(), hypothesisContext: builtKnowledge(6), recommendationContext, questionContext,
    }),
    ARABIC_HEAVY: () => input({
      ...conversation(Array.from({ length: 60 }, (_, i) => arabicTurn(i)).flat(), 'فاكر لما كلمتك عن المدير؟ حصل نفس الموضوع تاني النهارده'),
      memoryContext: Array.from({ length: 40 }, (_, i): ModelRouterMemoryContext => ({ type: 'PERSONAL_FACT', content: `${'ساكن في حي هادئ قريب من الشغل والمدرسة '.repeat(3)}${i}`, about: 'USER' })),
      hypothesisContext: builtKnowledge(200, 'ARABIC'), recommendationContext,
    }),
    KNOWLEDGE_ABUNDANT: () => input({
      ...conversation(arabicTurn(1), 'إيه اللي بيتكرر في كلامي عن الشغل؟'),
      hypothesisContext: builtKnowledge(384), recommendationContext,
    }),
  } as const;

  it.each(Object.keys(cases) as Array<keyof typeof cases>)('%s: admitted and omitted by estimated tokens, within the request ceiling', (name) => {
    const result = assembler().assemble(cases[name]());
    expect(result.finalInputTokens).toBe(tokensOfSerialized(result));
    expect(result.finalInputTokens).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
    expect(result.finalRequestTokens).toBeLessThanOrEqual(MODEL_REQUEST_TOKEN_CEILING);
    // The assembler itself never decides by bytes in these cases: every slice it limits, it limits by tokens.
    for (const decision of result.decisions) {
      if (decision.limitedBy) expect(decision.limitedBy).toBe('TOKEN_BUDGET');
    }
    const hr = decisionFor(result, 'HYPOTHESIS_RECOMMENDATION');
    if (result.request.hypothesisContext) expect(hr.outcome).toBe('INCLUDED_FULL'); // what the AKC builds is never omitted whole
    if (process.env.QIR_A3_EVIDENCE === '1') {
      // eslint-disable-next-line no-console
      console.log(`QIR_A3_EVIDENCE ${JSON.stringify({
        name, path: result.request.path, finalInputTokens: result.finalInputTokens, finalTextBytes: result.finalTextBytes,
        outputReserveTokens: result.outputReserveTokens, finalRequestTokens: result.finalRequestTokens, mandatoryCoreTokens: result.mandatoryCoreTokens,
        historyMessages: result.request.context.length - 1, readings: result.request.hypothesisContext?.hypotheses.length ?? 0,
        readingsAvailable: result.request.hypothesisContext?.candidateHypothesisCount ?? 0, memoryItems: result.request.memoryContext?.length ?? 0,
        akcStops: { ...akcStops },
        decisions: result.decisions.map((d) => [d.source, d.outcome, d.offeredTokens, d.retainedTokens, d.retainedBytes, d.limitedBy ?? '-']),
      })}`);
    }
  });

  it('SIMPLE spends little and COMPLEX more; nothing is added because space remains', () => {
    const simple = assembler().assemble(cases.SIMPLE());
    const complex = assembler().assemble(cases.COMPLEX());
    expect(simple.decisions.every((d) => d.outcome === 'NOT_PRESENT')).toBe(true);
    expect(simple.finalInputTokens).toBe(simple.mandatoryCoreTokens);
    expect(complex.finalInputTokens).toBeGreaterThan(simple.finalInputTokens);
    expect(complex.request.hypothesisContext?.hypotheses).toHaveLength(6);
  });

  it('ARABIC_HEAVY and KNOWLEDGE_ABUNDANT: the knowledge context is decided by the token slice, not by a count', () => {
    const abundant = assembler().assemble(cases.KNOWLEDGE_ABUNDANT());
    const readings = abundant.request.hypothesisContext!;
    expect(readings.hypotheses.length).toBeGreaterThan(8); // the retired fixed bound
    expect(readings.hypotheses.length).toBeLessThan(384);
    expect(readings.truncated).toBe(true);
    expect(decisionFor(abundant, 'HYPOTHESIS_RECOMMENDATION').retainedTokens).toBeLessThanOrEqual(HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
    // Declared residual (A3.5): half of these statements are English, so the Latin-letter-heavy package reaches the
    // unchanged v1 byte resource ceiling (24 KiB) before the 6,144-token slice. Byte capacity for Latin text is v1's.
    expect(akcStops['384:MIXED']).toBe('BYTE_RESOURCE_CEILING');
    const heavy = assembler().assemble(cases.ARABIC_HEAVY());
    // Arabic statements: the TOKEN slice stops the knowledge context - Arabic never meets the byte ceiling first.
    expect(akcStops['200:ARABIC']).toBe('TOKEN_BUDGET');
    expect(heavy.request.hypothesisContext!.hypotheses.length).toBeLessThan(200);
    expect(decisionFor(heavy, 'HISTORY')).toMatchObject({ outcome: 'PARTIALLY_RETAINED', limitedBy: 'TOKEN_BUDGET' });
    expect(decisionFor(heavy, 'MEMORY')).toMatchObject({ outcome: 'PARTIALLY_RETAINED', limitedBy: 'TOKEN_BUDGET' });
    expect(decisionFor(heavy, 'HYPOTHESIS_RECOMMENDATION').outcome).toBe('INCLUDED_FULL');
  });
});
