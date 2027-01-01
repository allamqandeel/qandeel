import { createHash } from 'node:crypto';
import { IntegratedContextBudgetAssemblerService } from './integrated-context-budget-assembler.service';
import {
  EARLIER_EXCHANGES_BUDGET_TOKENS, HISTORY_STEP_TOKENS, GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES, GLOBAL_MODEL_INPUT_TOKEN_BUDGET, HISTORY_BUDGET_BYTES, HISTORY_BUDGET_TOKENS,
  HUMAN_INTELLIGENCE_BUDGET_TOKENS, IntegratedContextBudgetInvariantError, MANDATORY_CORE_BUDGET_TOKENS, MEMORY_BUDGET_TOKENS,
  MODEL_OUTPUT_RESERVE_TOKENS, MODEL_REQUEST_TOKEN_CEILING, PERSONAL_REPLY_ANSWER_TOKENS, READINGS_BUDGET_TOKENS, RESOURCE_BYTES_PER_BUDGET_TOKEN,
  type IntegratedContextAssemblyInput, type IntegratedContextAssemblyResult, type IntegratedContextBudgetSource, type IntegratedContextSourceDecision,
} from './integrated-context-budget-contract';
import {
  estimateSerializedRequestTokens, inputTokenUnits, MESSAGE_OVERHEAD_TOKEN_UNITS, REQUEST_OVERHEAD_TOKEN_UNITS, tokensFromUnits,
} from '../model-router/input-token-estimate';
import type { ModelRouterContextMessage } from '../model-router/model-router.types';
import type { PersonalKnowledgeItem, PersonalReplyKnowledge, ReplyMoment } from '../model-router/personal-reply-context.types';
import * as personalRequest from '../model-router/personal-request';
import { renderHumanIntelligence, renderModelRequest, renderMoment, renderPersonalCore } from '../model-router/personal-request';
import { OPENAI_LIVE_CALL, OPENAI_MAX_OUTPUT_TOKENS } from '../model-router/providers/openai/openai-model-router.config';
import { OPENAI_REASONING_EFFORTS, openAIMaxOutputTokens } from '../model-router/providers/openai/openai-client';
import { DEEPSEEK_LIVE_CALL, DEEPSEEK_MAX_OUTPUT_TOKENS } from '../model-router/providers/deepseek/deepseek-model-router.config';
import { buildHumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics';
import type { HumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics.types';
import type { HimModelContext } from '../human-model/him-fast-deep-consumption.types';
import type { HimInteractionAdaptation } from '../human-model/him-interaction-adaptation.types';
import type { HimBrainContext } from '../human-model/him-brain-context.types';
import type { TelemetryService } from '../observability/telemetry.service';

// QIR-004 Integrated Context Budget, Amendment A4 (ISR-01 Stage 5, CA-S5-07): the one place a Personal reply is assembled.
//
// Every proof is a DETERMINISTIC PURE FIXTURE: no provider call, no network, no database, no timer and no timing
// assertion. What a request weighs is re-measured here through the SAME renderer the adapters use.

const utf8 = (value: string): number => Buffer.byteLength(value, 'utf8');
const INSTRUCTIONS = 'the approved personal instructions';
const CURRENT_USER = 'the canonical current user turn';
const MOMENT: ReplyMoment = { today: '2026-12-23', weekday: 'Wednesday', time: '21:10', timeZone: 'Africa/Cairo' };

const telemetryDouble = () => ({ recordContextBudgetSourceDecision: jest.fn(), recordContextBudgetBytes: jest.fn() });
const assembler = (telemetry: unknown = telemetryDouble()) => new IntegratedContextBudgetAssemblerService(telemetry as TelemetryService);

const exchange = (userContent: string, assistantContent: string): ModelRouterContextMessage[] => [
  { role: 'USER', content: userContent }, { role: 'ASSISTANT', content: assistantContent },
];
const conversation = (history: ReadonlyArray<ModelRouterContextMessage>, currentUserContent = CURRENT_USER) => ({
  messages: [...history, { role: 'USER' as const, content: currentUserContent }], currentUserContent,
});
const input = (overrides: Partial<IntegratedContextAssemblyInput> = {}): IntegratedContextAssemblyInput => ({
  path: 'FAST', instructionSet: 'andeel-personal-reply-v3', instructions: INSTRUCTIONS, ...conversation([]), moment: MOMENT,
  locale: 'und', latencyBudgetMs: 25_000, answerTokens: PERSONAL_REPLY_ANSWER_TOKENS, ...overrides,
});
const item = (h: string, statement: string, more: Partial<PersonalKnowledgeItem> = {}): PersonalKnowledgeItem => ({
  h, statement, about: 'USER', kind: 'STATED', state: 'CURRENT', ...more,
});
/** An item whose statement alone weighs `tokens` estimated tokens, in Arabic letters (55 units, 2 bytes each). */
const heavy = (h: string, tokens: number, more: Partial<PersonalKnowledgeItem> = {}) => item(h, 'ق'.repeat(Math.floor((tokens * 100) / 55)), more);
/** One exchange weighing about `tokens`, both messages and their framing included, marked so its place can be read. */
const heavyExchange = (mark: string, tokens: number) => {
  const letters = Math.floor(((tokens - 20) * 100) / 55 / 2);
  return exchange(`${mark}u ${'ق'.repeat(letters)}`, `${mark}a ${'ق'.repeat(letters)}`);
};
const marks = (result: IntegratedContextAssemblyResult): string[] => result.request.context.slice(0, -1).map((message) => message.content.split(' ')[0]);
const handles = (result: IntegratedContextAssemblyResult) => ({
  about: result.request.personalReply!.knowledge.aboutThisPerson.map((known) => known.h),
  inPlay: result.request.personalReply!.knowledge.inPlay.map((known) => known.h),
});
const decisionFor = (result: IntegratedContextAssemblyResult, source: IntegratedContextBudgetSource): IntegratedContextSourceDecision =>
  result.decisions.find((decision) => decision.source === source)!;

/** The whole request, measured from what the adapters render: the independent side of the accounting identity. */
const measured = (result: IntegratedContextAssemblyResult) => {
  const rendered = renderModelRequest(result.request);
  return {
    tokens: estimateSerializedRequestTokens({ instructions: rendered.instructions, messages: rendered.messages.map((message) => message.content) }),
    bytes: utf8(rendered.instructions) + rendered.messages.reduce((sum, message) => sum + utf8(message.content), 0),
  };
};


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

// An envelope whose ACTUAL rendered contribution exceeds the 2048-token room.
const oversizedHumanIntelligence = (): HumanIntelligenceProviderSemantics =>
  buildHumanIntelligenceProviderSemantics({ himContext: himContext(200) })!;

// ---------------------------------------------------------------------------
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


describe('QIR-004 A4 the frozen budget', () => {
  it('partitions the unchanged 32,768-token input ceiling: guaranteed rooms, never maxima', () => {
    expect([MANDATORY_CORE_BUDGET_TOKENS, HISTORY_BUDGET_TOKENS, MEMORY_BUDGET_TOKENS, READINGS_BUDGET_TOKENS, HUMAN_INTELLIGENCE_BUDGET_TOKENS])
      .toEqual([12288, 8192, 4096, 6144, 2048]);
    expect(GLOBAL_MODEL_INPUT_TOKEN_BUDGET).toBe(32768);
    expect(MANDATORY_CORE_BUDGET_TOKENS + HISTORY_BUDGET_TOKENS + MEMORY_BUDGET_TOKENS + READINGS_BUDGET_TOKENS + HUMAN_INTELLIGENCE_BUDGET_TOKENS)
      .toBe(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
    expect(RESOURCE_BYTES_PER_BUDGET_TOKEN).toBe(4);
    expect(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES).toBe(131072);
  });

  it('the World replies\' own history bound is unchanged (they do not assemble here)', () => {
    expect(HISTORY_BUDGET_BYTES).toBe(16 * 1024);
  });

  it('reserves at least every configured reply router\'s output and reasoning cap, and the Personal answer\'s, under one ceiling', () => {
    expect(PERSONAL_REPLY_ANSWER_TOKENS).toBe(2800);
    expect(MODEL_OUTPUT_RESERVE_TOKENS).toEqual({ FAST: 2800 + 25_000, DEEP: 2800 + 25_000 });
    expect(MODEL_REQUEST_TOKEN_CEILING).toBe(32768 + 27_800);
    for (const path of ['FAST', 'DEEP'] as const) {
      for (const effort of OPENAI_REASONING_EFFORTS) {
        expect(openAIMaxOutputTokens(OPENAI_MAX_OUTPUT_TOKENS[path], effort)).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS[path]);
        expect(openAIMaxOutputTokens(PERSONAL_REPLY_ANSWER_TOKENS, effort)).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS[path]);
        expect(openAIMaxOutputTokens(OPENAI_LIVE_CALL.maxOutputTokens, effort)).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS[path]);
      }
      expect(DEEPSEEK_MAX_OUTPUT_TOKENS[path]).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS[path]);
      expect(DEEPSEEK_LIVE_CALL.maxOutputTokens).toBeLessThanOrEqual(MODEL_OUTPUT_RESERVE_TOKENS[path]);
      const result = assembler().assemble(input({ path }));
      expect(result.outputReserveTokens).toBe(27_800);
      expect(result.finalRequestTokens).toBe(result.finalInputTokens + 27_800);
    }
  });
});

describe('QIR-004 A4 the core is always whole', () => {
  it('sends the instructions, Safety\'s guidance, the moment and the person\'s message exactly, the message last', () => {
    const result = assembler().assemble(input({ safetyGuidance: 'higher safety', ...conversation(exchange('q1', 'a1')) }));
    expect(result.request.behavioralGuidance).toBe(INSTRUCTIONS);
    expect(result.request.safetyGuidance).toBe('higher safety');
    expect(result.request.personalReply!.moment).toBe(MOMENT);
    expect(result.request.personalReply!.instructionSet).toBe('andeel-personal-reply-v3');
    const rendered = renderModelRequest(result.request);
    expect(rendered.instructions).toBe(`${INSTRUCTIONS}\n\nSafety guidance for this turn:\nhigher safety`);
    expect(rendered.messages.at(-1)).toEqual({ role: 'USER', content: CURRENT_USER });
  });

  it('a core over its set-aside room is still sent whole; only what is left for the others shrinks', () => {
    const current = 'ق'.repeat(30_000); // 16,500 tokens, over the 12,288 set aside
    const result = assembler().assemble(input({
      ...conversation(Array.from({ length: 40 }, (_, i) => heavyExchange(`m${i}`, 1_000)).flat(), current),
      knowledge: { aboutThisPerson: [heavy('k1', 500)], inPlay: [] },
    }));
    expect(result.mandatoryCoreTokens).toBeGreaterThan(MANDATORY_CORE_BUDGET_TOKENS);
    expect(result.request.context.at(-1)!.content).toBe(current);
    expect(handles(result).about).toEqual(['k1']);
    expect(decisionFor(result, 'HISTORY').retainedTokens).toBeGreaterThan(HISTORY_BUDGET_TOKENS - 1_000);
    expect(result.finalInputTokens).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
  });

  it('fails CLOSED when the core alone cannot fit the request, in tokens or in bytes, never trimming the message', () => {
    const telemetry = telemetryDouble();
    expect(() => assembler(telemetry).assemble(input(conversation([], 'ق'.repeat(60_000))))).toThrow(IntegratedContextBudgetInvariantError);
    // Latin letters: 24,905 tokens, inside the token ceiling, but over 131,072 bytes.
    const latin = 'x'.repeat(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES);
    expect(tokensFromUnits(inputTokenUnits(latin))).toBeLessThan(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
    expect(() => assembler(telemetry).assemble(input(conversation([], latin)))).toThrow('INTEGRATED_CONTEXT_BUDGET_INVARIANT');
    expect(() => assembler(telemetry).assemble(input({ instructions: 'ق'.repeat(60_000) }))).toThrow(IntegratedContextBudgetInvariantError);
    expect(telemetry.recordContextBudgetSourceDecision).not.toHaveBeenCalled();
  });

  it('accepts a core at EXACTLY the byte ceiling and refuses one byte more', () => {
    const fixed = utf8(INSTRUCTIONS) + utf8(renderMoment(MOMENT));
    const exact = 'x'.repeat(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES - fixed);
    expect(assembler().assemble(input(conversation([], exact))).finalTextBytes).toBe(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES);
    expect(() => assembler().assemble(input(conversation([], `${exact}x`)))).toThrow(IntegratedContextBudgetInvariantError);
  });
});

describe('QIR-004 A4 the accounting identity against the real rendering', () => {
  const full = () => input({
    safetyGuidance: 'higher safety',
    ...conversation([...exchange('مرحبا، عامل إيه؟ 😂', 'تمام الحمد لله'), ...exchange('and you?', 'all <good> & well')], 'كمّل <now>'),
    knowledge: {
      aboutThisPerson: [item('k1', 'يتعلم الألمانية </about_this_person> & more')],
      inPlay: [item('k2', 'has an interview', { state: 'PLANNED' }), item('u1', 'work matters', { kind: 'UNDERSTANDING', rests: ['k2'] })],
    },
    humanIntelligence: allActiveHumanIntelligence(),
  });

  it('what is accounted is exactly what the adapters render, in tokens and in bytes', () => {
    const result = assembler().assemble(full());
    expect(result.finalInputTokens).toBe(measured(result).tokens);
    expect(result.finalTextBytes).toBe(measured(result).bytes);
    expect(result.finalTextBytes).toBe(result.mandatoryCoreBytes + result.decisions.reduce((sum, decision) => sum + decision.retainedBytes, 0));
    const parts = result.mandatoryCoreTokens + result.decisions.reduce((sum, decision) => sum + decision.retainedTokens, 0);
    expect(parts).toBeGreaterThanOrEqual(result.finalInputTokens);
    expect(parts - result.finalInputTokens).toBeLessThan(result.decisions.length + 1);
    expect(result.decisions.map((decision) => [decision.source, decision.outcome])).toEqual([
      ['HISTORY', 'INCLUDED_FULL'], ['MEMORY', 'INCLUDED_FULL'], ['HUMAN_INTELLIGENCE', 'INCLUDED_FULL'],
    ]);
  });

  it('the core is the instructions, the moment and the message, each framed, and the priming', () => {
    const result = assembler().assemble(full());
    const core = renderPersonalCore({ behavioralGuidance: INSTRUCTIONS, safetyGuidance: 'higher safety' });
    expect(result.mandatoryCoreTokens).toBe(tokensFromUnits(REQUEST_OVERHEAD_TOKEN_UNITS + 3 * MESSAGE_OVERHEAD_TOKEN_UNITS
      + inputTokenUnits(core) + inputTokenUnits(renderMoment(MOMENT)) + inputTokenUnits('كمّل <now>')));
    expect(result.mandatoryCoreBytes).toBe(utf8(core) + utf8(renderMoment(MOMENT)) + utf8('كمّل <now>'));
  });

  it('charges knowledge as rendered, after escaping, never by the raw statement', () => {
    const plain = assembler().assemble(input({ knowledge: { aboutThisPerson: [item('k1', 'aaaaaaaaaa')], inPlay: [] } }));
    const markup = assembler().assemble(input({ knowledge: { aboutThisPerson: [item('k1', '<<<<<<<<<<')], inPlay: [] } }));
    expect(decisionFor(markup, 'MEMORY').retainedBytes - decisionFor(plain, 'MEMORY').retainedBytes).toBe(50);
  });

  it('fails CLOSED when the rendering drifts from the accounting', () => {
    const original = personalRequest.renderModelRequest;
    const drift = jest.spyOn(personalRequest, 'renderModelRequest').mockImplementation((request) => {
      const rendered = original(request);
      return { ...rendered, instructions: `${rendered.instructions} ` };
    });
    try {
      expect(() => assembler().assemble(full())).toThrow(IntegratedContextBudgetInvariantError);
    } finally { drift.mockRestore(); }
  });
});

describe('QIR-004 A4 the conversation', () => {
  it('keeps a whole conversation that fits, in order', () => {
    const history = [...exchange('q1', 'a1'), ...exchange('q2', 'a2')];
    const result = assembler().assemble(input(conversation(history)));
    expect(result.request.context).toEqual([...history, { role: 'USER', content: CURRENT_USER }]);
    expect(decisionFor(result, 'HISTORY').outcome).toBe('INCLUDED_FULL');
  });

  it('goes past its guaranteed room when the others leave capacity, whole exchanges, newest and contiguous', () => {
    const history = Array.from({ length: 60 }, (_, i) => heavyExchange(`m${i}`, 1_000)).flat();
    const result = assembler().assemble(input(conversation(history)));
    const held = decisionFor(result, 'HISTORY');
    expect(held.outcome).toBe('PARTIALLY_RETAINED');
    expect(held.retainedTokens).toBeGreaterThan(3 * HISTORY_BUDGET_TOKENS - HISTORY_STEP_TOKENS);
    const kept = marks(result);
    expect(kept.length % 2).toBe(0);
    expect(kept).toEqual(Array.from({ length: kept.length / 2 }, (_, i) => 60 - kept.length / 2 + i).flatMap((i) => [`m${i}u`, `m${i}a`]));
    for (const message of result.request.context.slice(0, -1)) expect(history).toContainEqual(message);
    expect(result.finalInputTokens).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
    expect(GLOBAL_MODEL_INPUT_TOKEN_BUDGET - result.finalInputTokens).toBeLessThan(HISTORY_STEP_TOKENS + 2_020); // no room but what one step may leave
  });

  it('no count of exchanges bounds it: two hundred short ones are all kept', () => {
    const result = assembler().assemble(input(conversation(Array.from({ length: 200 }, () => exchange('ok', 'ok')).flat())));
    expect(result.request.context).toHaveLength(401);
    expect(decisionFor(result, 'HISTORY').outcome).toBe('INCLUDED_FULL');
  });

  it('never skips a newer exchange that does not fit in favour of an older, smaller one', () => {
    const result = assembler().assemble(input(conversation([...exchange('old', 'small'), ...exchange('new', 'ق'.repeat(60_000))])));
    expect(result.request.context).toEqual([{ role: 'USER', content: CURRENT_USER }]);
    expect(decisionFor(result, 'HISTORY')).toMatchObject({ outcome: 'OMITTED_BUDGET', retainedTokens: 0, retainedBytes: 0 });
  });

  it('admits by tokens: Arabic and Latin conversations of the same bytes are not treated the same', () => {
    const many = (text: string) => Array.from({ length: 200 }, () => exchange(text, text)).flat();
    const arabic = assembler().assemble(input(conversation(many('ق'.repeat(500)))));
    const latin = assembler().assemble(input(conversation(many('x'.repeat(1_000)))));
    expect(decisionFor(arabic, 'HISTORY').offeredBytes).toBe(decisionFor(latin, 'HISTORY').offeredBytes);
    expect(latin.request.context.length).toBeGreaterThan(arabic.request.context.length);
    expect(latin.finalTextBytes).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES); // only Latin text can reach the byte ceiling
    expect(latin.finalInputTokens).toBeLessThan(GLOBAL_MODEL_INPUT_TOKEN_BUDGET - 2_000);
    expect(GLOBAL_MODEL_INPUT_TOKEN_BUDGET - arabic.finalInputTokens).toBeLessThan(600);
  });

  it('reports NOT_PRESENT for a first turn', () => {
    expect(decisionFor(assembler().assemble(input()), 'HISTORY')).toMatchObject({ outcome: 'NOT_PRESENT', offeredTokens: 0, retainedTokens: 0 });
  });
});

describe('QIR-004 A4 older exchanges the message reaches back to', () => {
  const history = () => conversation(Array.from({ length: 60 }, (_, i) => heavyExchange(`m${i}`, 1_000)).flat());
  const newest = (result: IntegratedContextAssemblyResult) => marks(result).filter((mark) => mark.endsWith('u'));

  it('are given before the message, whole, within their own bound; the conversation shown stays contiguous', () => {
    expect(EARLIER_EXCHANGES_BUDGET_TOKENS).toBe(2_048);
    const earlierExchanges = jest.fn(() => [5, 2, 9]);
    const result = assembler().assemble(input({ ...history(), earlierExchanges }));
    const kept = newest(result);
    const told = result.request.personalReply!.toldEarlier!;
    expect(told.map(({ they }) => they.split(' ')[0])).toEqual(['m2u', 'm5u']); // two fit 2,048 tokens; conversation order, not rank order
    expect(told[0].you.startsWith('m2a ')).toBe(true);
    const rest = kept;
    expect(rest).toEqual(Array.from({ length: rest.length }, (_, i) => `m${60 - rest.length + i}u`));
    expect(rest.length).toBeGreaterThan(8); // the newest ones the guaranteed room holds are never replaced
    expect(result.finalInputTokens).toBe(measured(result).tokens);
    expect(result.finalInputTokens).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
    expect(decisionFor(result, 'HISTORY').outcome).toBe('PARTIALLY_RETAINED');
    const [[older]] = earlierExchanges.mock.calls as unknown as [[ReadonlyArray<{ user: string; reply: string }>]];
    expect(older[0].user.startsWith('m0u ')).toBe(true);
    expect(older[0].reply.startsWith('m0a ')).toBe(true);
    expect(older.length).toBeGreaterThan(30); // only the exchanges that found no room are offered
  });

  it('one the newest then reach again is carried once, and a conversation that fits asks nothing', () => {
    const last = jest.fn((older: ReadonlyArray<unknown>) => [older.length - 1]);
    const result = assembler().assemble(input({ ...history(), earlierExchanges: last }));
    expect(new Set(newest(result)).size).toBe(newest(result).length);
    expect(result.finalInputTokens).toBe(measured(result).tokens);
    const unused = jest.fn(() => []);
    assembler().assemble(input({ ...conversation(exchange('q', 'a')), earlierExchanges: unused }));
    expect(unused).not.toHaveBeenCalled();
  });

  it('never takes the room guaranteed to what is known', () => {
    const knowledge = { aboutThisPerson: [], inPlay: Array.from({ length: 9 }, (_, i) => heavy(`u${i}`, 1_000)) };
    expect(handles(assembler().assemble(input({ ...history(), knowledge, earlierExchanges: () => [1, 2, 3] }))).inPlay).toHaveLength(9);
  });

  it('fails CLOSED on an index that names no waiting exchange', () => {
    for (const index of [59, 60, -1]) expect(() => assembler().assemble(input({ ...history(), earlierExchanges: () => [index] }))).toThrow(IntegratedContextBudgetInvariantError);
  });
});

describe('QIR-004 A4 what is known', () => {
  const longHistory = () => conversation(Array.from({ length: 60 }, (_, i) => heavyExchange(`m${i}`, 1_000)).flat());

  it('both blocks travel in the order given, item by item unchanged', () => {
    const knowledge: PersonalReplyKnowledge = { aboutThisPerson: [item('k2', 'b'), item('k1', 'a')], inPlay: [item('u1', 'c', { kind: 'UNDERSTANDING', rests: ['k1'] })] };
    const result = assembler().assemble(input({ knowledge }));
    expect(result.request.personalReply!.knowledge).toEqual(knowledge);
    expect(decisionFor(result, 'MEMORY').outcome).toBe('INCLUDED_FULL');
  });

  it('is guaranteed its room however long the conversation is, and the conversation is guaranteed its own', () => {
    const result = assembler().assemble(input({
      ...longHistory(), knowledge: { aboutThisPerson: Array.from({ length: 4 }, (_, i) => heavy(`k${i}`, 1_000)), inPlay: Array.from({ length: 5 }, (_, i) => heavy(`u${i}`, 1_000)) },
    }));
    expect(handles(result)).toEqual({ about: ['k0', 'k1', 'k2', 'k3'], inPlay: ['u0', 'u1', 'u2', 'u3', 'u4'] });
    expect(decisionFor(result, 'HISTORY').retainedTokens).toBeGreaterThan(HISTORY_BUDGET_TOKENS);
    const crowded = assembler().assemble(input({ ...longHistory(), knowledge: { aboutThisPerson: [], inPlay: Array.from({ length: 60 }, (_, i) => heavy(`u${i}`, 1_000)) } }));
    expect(decisionFor(crowded, 'HISTORY').retainedTokens).toBeGreaterThan(HISTORY_BUDGET_TOKENS - 1_000);
    expect(decisionFor(crowded, 'MEMORY').retainedTokens).toBeGreaterThan(MEMORY_BUDGET_TOKENS + READINGS_BUDGET_TOKENS - 1_100);
  });

  it('what is left over goes to the conversation FIRST, then to knowledge that qualified without room', () => {
    const waiting = Array.from({ length: 10 }, (_, i) => heavy(`o${i}`, 1_000));
    const long = assembler().assemble(input({ ...longHistory(), knowledgeOverflow: waiting }));
    expect(handles(long).inPlay.length).toBeLessThanOrEqual(5); // only what one step of the conversation left
    expect(decisionFor(long, 'HISTORY').retainedTokens).toBeGreaterThan(3 * HISTORY_BUDGET_TOKENS - HISTORY_STEP_TOKENS);
    const short = assembler().assemble(input({ ...conversation(heavyExchange('m', 1_000)), knowledgeOverflow: waiting }));
    expect(handles(short).inPlay).toEqual(waiting.map((known) => known.h));
    expect(decisionFor(short, 'MEMORY').outcome).toBe('INCLUDED_FULL');
  });

  it('offered items past the guaranteed room come back in the leftover pass, before the overflow', () => {
    const result = assembler().assemble(input({
      knowledge: { aboutThisPerson: Array.from({ length: 12 }, (_, i) => heavy(`k${i}`, 1_000)), inPlay: [heavy('p0', 1_000)] },
      knowledgeOverflow: [heavy('o0', 1_000)],
    }));
    expect(decisionFor(result, 'MEMORY').retainedTokens).toBeGreaterThan(MEMORY_BUDGET_TOKENS + READINGS_BUDGET_TOKENS);
    expect([...handles(result).about].sort()).toEqual(Array.from({ length: 12 }, (_, i) => `k${i}`).sort());
    expect(handles(result).inPlay).toEqual(['p0', 'o0']);
  });

  it('an item too large for the room left keeps no smaller one out, and is never cut', () => {
    const result = assembler().assemble(input({ knowledge: { aboutThisPerson: [heavy('big', 40_000), item('k1', 'small')], inPlay: [] } }));
    expect(handles(result).about).toEqual(['k1']);
    expect(decisionFor(result, 'MEMORY').outcome).toBe('PARTIALLY_RETAINED');
  });

  describe('K-11: the facts of one unsettled slot are carried together or not at all', () => {
    const pair = [['a', 'b']];

    it('both fit: both are carried, in the order given, among the others', () => {
      const result = assembler().assemble(input({ knowledge: { aboutThisPerson: [], inPlay: [item('x', 'x'), item('a', 'one'), item('y', 'y'), item('b', 'two')] }, knowledgeTogether: pair }));
      expect([...handles(result).inPlay].sort()).toEqual(['a', 'b', 'x', 'y']);
    });

    it('only one would fit: neither is carried, and another item takes the room', () => {
      const result = assembler().assemble(input({ knowledge: { aboutThisPerson: [], inPlay: [item('a', 'one'), heavy('b', 40_000), item('x', 'x')] }, knowledgeTogether: pair }));
      expect(handles(result).inPlay).toEqual(['x']);
    });

    it('the same holds in the leftover pass', () => {
      const result = assembler().assemble(input({ knowledgeOverflow: [item('a', 'one'), heavy('b', 40_000), item('x', 'x')], knowledgeTogether: pair }));
      expect(handles(result).inPlay).toEqual(['x']);
    });

    it('one offered in the guaranteed room and the other only in the overflow: still never one alone', () => {
      const result = assembler().assemble(input({ knowledge: { aboutThisPerson: [], inPlay: [item('a', 'one')] }, knowledgeOverflow: [heavy('b', 40_000)], knowledgeTogether: pair }));
      expect(handles(result).inPlay).toEqual([]);
    });

    it('one in the standing picture and the other in play: still never one alone', () => {
      const result = assembler().assemble(input({ knowledge: { aboutThisPerson: [item('a', 'one')], inPlay: [heavy('b', 40_000)] }, knowledgeTogether: pair }));
      expect(handles(result)).toEqual({ about: [], inPlay: [] });
    });
  });

  it('strips from `rests` every handle the reply does not carry, and the field when none is left', () => {
    const result = assembler().assemble(input({
      knowledge: {
        aboutThisPerson: [heavy('big', 40_000), item('k1', 'a')],
        inPlay: [
          item('u1', 'b', { kind: 'UNDERSTANDING', rests: ['k1', 'big'] }), item('u2', 'c', { kind: 'UNDERSTANDING', rests: ['big'] }),
          item('u3', 'd', { kind: 'UNDERSTANDING', rests: ['k1'] }),
        ],
      },
    }));
    const [u1, u2, u3] = result.request.personalReply!.knowledge.inPlay;
    expect(u1.rests).toEqual(['k1']);
    expect('rests' in u2).toBe(false);
    expect(u3.rests).toEqual(['k1']);
    const rendered = renderModelRequest(result.request);
    expect(JSON.stringify(rendered)).not.toContain('big');
    expect(result.finalInputTokens).toBe(measured(result).tokens);
  });

  it('never mutates what it was given', () => {
    const knowledge: PersonalReplyKnowledge = { aboutThisPerson: [heavy('big', 40_000)], inPlay: [item('u1', 'b', { kind: 'UNDERSTANDING', rests: ['big'] })] };
    const before = JSON.stringify(knowledge);
    assembler().assemble(input({ knowledge }));
    expect(JSON.stringify(knowledge)).toBe(before);
  });

  it('nothing known renders no container and reports NOT_PRESENT', () => {
    const result = assembler().assemble(input());
    expect(decisionFor(result, 'MEMORY').outcome).toBe('NOT_PRESENT');
    expect(JSON.stringify(renderModelRequest(result.request))).not.toMatch(/about_this_person|in_play/u);
  });
});

describe('QIR-004 A4 Human Intelligence is whole or absent', () => {
  it('sends the canonical all-active envelope by identity, without the World replies\' integrated charter', () => {
    const humanIntelligence = allActiveHumanIntelligence();
    const result = assembler().assemble(input({ humanIntelligence }));
    expect(result.request.humanIntelligence).toBe(humanIntelligence);
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE')).toMatchObject({ outcome: 'INCLUDED_FULL', retainedBytes: QHIA_013_ALL_ACTIVE_INCREMENTAL_BYTES });
    expect(utf8(renderHumanIntelligence(humanIntelligence))).toBe(QHIA_013_ALL_ACTIVE_INCREMENTAL_BYTES);
    const { instructions } = renderModelRequest(result.request);
    expect(instructions).toContain('Human Intelligence below is server-owned support');
    expect(instructions).not.toContain('Integrated intelligence authority for this turn');
  });

  it('omits an oversized envelope ATOMICALLY and unchanged, whatever room the others leave', () => {
    const humanIntelligence = oversizedHumanIntelligence();
    const snapshot = JSON.stringify(humanIntelligence);
    const result = assembler().assemble(input({ humanIntelligence }));
    expect(result.request.humanIntelligence).toBeUndefined();
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE')).toMatchObject({ outcome: 'OMITTED_BUDGET', retainedTokens: 0 });
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE').offeredTokens).toBeGreaterThan(HUMAN_INTELLIGENCE_BUDGET_TOKENS);
    expect(renderModelRequest(result.request).instructions).toBe(INSTRUCTIONS);
    expect(JSON.stringify(humanIntelligence)).toBe(snapshot);
  });

  it('reports NOT_PRESENT when no envelope exists', () => {
    const result = assembler().assemble(input());
    expect(decisionFor(result, 'HUMAN_INTELLIGENCE').outcome).toBe('NOT_PRESENT');
    expect('humanIntelligence' in result.request).toBe(false);
  });
});

describe('QIR-004 A4 the request it builds', () => {
  it('carries the answer allowance only when one is given (a live call keeps its router\'s bound)', () => {
    expect(assembler().assemble(input()).request.answerTokens).toBe(2800);
    expect('answerTokens' in assembler().assemble(input({ answerTokens: undefined })).request).toBe(false);
  });

  it('passes path, locale and latency through, and carries no Formal Question, Recommendation, Hypothesis or Memory channel', () => {
    for (const [path, latencyBudgetMs] of [['FAST', 25_000], ['DEEP', 10_000]] as const) {
      const { request } = assembler().assemble(input({ path, latencyBudgetMs, locale: 'ar' }));
      expect(request).toMatchObject({ task: 'CONVERSATIONAL_RESPONSE', path, complexity: 'LOW', locale: 'ar', modality: 'TEXT', latencyBudgetMs, costBudget: 'LOW', safetyLevel: 'STANDARD' });
      for (const gone of ['questionContext', 'recommendationContext', 'hypothesisContext', 'memoryContext']) expect(gone in request).toBe(false);
    }
  });
});

describe('QIR-004 A4 bounded fail-soft telemetry', () => {
  it('emits one finite decision per source and byte VALUES, never byte labels', () => {
    const telemetry = telemetryDouble();
    const result = assembler(telemetry).assemble(input({ ...conversation(exchange('q1', 'a1')), knowledge: { aboutThisPerson: [item('k1', 'a')], inPlay: [] }, humanIntelligence: allActiveHumanIntelligence() }));
    expect(telemetry.recordContextBudgetSourceDecision.mock.calls).toEqual([
      ['HISTORY', 'INCLUDED_FULL', 'FAST'], ['MEMORY', 'INCLUDED_FULL', 'FAST'], ['HUMAN_INTELLIGENCE', 'INCLUDED_FULL', 'FAST'],
    ]);
    const byteCalls = telemetry.recordContextBudgetBytes.mock.calls;
    expect(byteCalls[0]).toEqual(['MANDATORY_CORE', 'RETAINED', 'FAST', result.mandatoryCoreBytes]);
    expect(byteCalls.at(-1)).toEqual(['FINAL_TOTAL', 'FINAL', 'FAST', result.finalTextBytes]);
    for (const [component, measurement, path, bytes] of byteCalls) {
      expect(['MANDATORY_CORE', 'HISTORY', 'MEMORY', 'HUMAN_INTELLIGENCE', 'FINAL_TOTAL']).toContain(component);
      expect(['OFFERED', 'RETAINED', 'FINAL']).toContain(measurement);
      expect(path).toBe('FAST');
      expect(Number.isSafeInteger(bytes)).toBe(true);
    }
  });

  it('never reports Human Intelligence as partly retained', () => {
    const seen = new Set<string>();
    for (const humanIntelligence of [undefined, allActiveHumanIntelligence(), oversizedHumanIntelligence()]) {
      seen.add(decisionFor(assembler().assemble(input({ humanIntelligence })), 'HUMAN_INTELLIGENCE').outcome);
    }
    expect([...seen]).toEqual(['NOT_PRESENT', 'INCLUDED_FULL', 'OMITTED_BUDGET']);
  });

  it('emits no content and no identifier', () => {
    const telemetry = telemetryDouble();
    assembler(telemetry).assemble(input({ ...conversation(exchange('a private question', 'a private answer'), 'a private turn'), knowledge: { aboutThisPerson: [item('k77', 'a private memory')], inPlay: [] } }));
    const emitted = JSON.stringify([telemetry.recordContextBudgetSourceDecision.mock.calls, telemetry.recordContextBudgetBytes.mock.calls]);
    for (const secret of ['private', 'k77', SESSION_CONTEXT_ID]) expect(emitted).not.toContain(secret);
  });

  it('cannot alter the assembly when it throws', () => {
    const explode = jest.fn(() => { throw new Error('telemetry exploded'); });
    const failing = assembler({ recordContextBudgetSourceDecision: explode, recordContextBudgetBytes: explode }).assemble(input(conversation(exchange('q1', 'a1'))));
    expect(failing).toEqual(assembler().assemble(input(conversation(exchange('q1', 'a1')))));
  });
});

describe('ISR-01 Stage 5 Step 1 (0296): what the conversation already says is not sent again', () => {
  const digest = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
  const known = item('m1', 'اتنقل لبنها');
  const reading = item('u1', 'قراءة', { kind: 'UNDERSTANDING', rests: ['m1'] });
  const offered = (history: ReadonlyArray<ModelRouterContextMessage>, digests: readonly string[], more: Partial<IntegratedContextAssemblyInput> = {}) => assembler().assemble(input({
    ...conversation(history), knowledge: { aboutThisPerson: [], inPlay: [known, reading] }, knowledgeSaidIn: new Map([['m1', digests]]), ...more,
  }));

  it('left out only by recorded origin, when the very message is in the request; Luna still has it, and nothing names what is not there', () => {
    const result = offered(exchange('اتنقلت بنها الأسبوع ده', 'مبروك'), [digest('اتنقلت بنها الأسبوع ده')]);
    expect(handles(result).inPlay).toEqual(['u1']);
    expect(result.request.personalReply!.knowledge.inPlay[0].rests).toBeUndefined();
    expect([...result.inConversation]).toEqual([['m1', 'اتنقلت بنها الأسبوع ده']]);
    expect(result.finalInputTokens).toBe(measured(result).tokens);
  });

  it('a similar text, another message, the current message alone, or one message of two: it is sent', () => {
    const history = exchange('اتنقلت بنها الأسبوع ده', 'مبروك');
    for (const digests of [[digest('اتنقل لبنها')], [digest('اتنقلت بنها الأسبوع ده'), digest('رسالة تانية')], [digest(CURRENT_USER)], []]) {
      const result = offered(history, digests);
      expect(handles(result).inPlay).toEqual(['m1', 'u1']);
      expect(result.inConversation.size).toBe(0);
    }
  });

  it('once its message leaves the conversation\'s room the item is sent, and so it is when the exchange it answered has left', () => {
    const long = Array.from({ length: 80 }, (_, at) => heavyExchange(`e${at}`, 1_000)).flat();
    const kept = marks(offered(long, [])).filter((mark) => mark.endsWith('u'));
    const oldestKept = long.findIndex((message) => message.content.startsWith(`${kept[0]} `));
    expect(oldestKept).toBeGreaterThan(0);
    expect(handles(offered(long, [digest(long[0].content)])).inPlay).toContain('m1');
    expect(handles(offered(long, [digest(long[oldestKept].content)])).inPlay).toContain('m1');
    expect(handles(offered(long, [digest(long[oldestKept + 2].content)])).inPlay).toEqual(['u1']);
  });
});

describe('ISR-01 Stage 5, Steps 2 and 3: what earlier messages brought stands beside them and never in place of the conversation', () => {
  const placed = (count: number, tokens: number) => Array.from({ length: count }, (_, index) => ({ said: `e${index}u ${'ق'.repeat(Math.floor((480 * 100) / 55 / 2))}`, items: [heavy(`m${index}`, tokens)] }));
  const talk = (count: number) => Array.from({ length: count }, (_, index) => exchange(`e${index}u ${'ق'.repeat(Math.floor((480 * 100) / 55 / 2))}`, `e${index}a ${'ق'.repeat(Math.floor((480 * 100) / 55 / 2))}`)).flat();
  const standing = (result: IntegratedContextAssemblyResult) => (result.request.personalReply!.placed ?? []).flatMap(({ items }) => items.map(({ h }) => h));
  const run = (count: number, tokens: number, more: Partial<IntegratedContextAssemblyInput> = {}) =>
    assembler().assemble(input({ ...conversation(talk(count)), knowledgePlaced: placed(count, tokens), ...more }));

  it('a long conversation carries exactly the exchanges it would carry with nothing beside them, but for the room of the last three', () => {
    const alone = marks(assembler().assemble(input(conversation(talk(90)))));
    const together = run(90, 200);
    expect(alone.length).toBeLessThan(180);
    // Three items of about 200 are at most two exchanges of about 500; ninety of them were forty.
    expect(marks(together).length).toBeGreaterThanOrEqual(alone.length - 4);
    expect(standing(together).slice(-3)).toEqual(['m87', 'm88', 'm89']);
    expect(standing(together).length).toBeLessThanOrEqual(5);
    expect(measured(together).tokens).toBeLessThanOrEqual(GLOBAL_MODEL_INPUT_TOKEN_BUDGET);
  });

  it('while there is room everything a message brought stays, each before the message that brought it', () => {
    const result = run(6, 100);
    expect(standing(result)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4', 'm5']);
    expect(result.request.personalReply!.placed!.map(({ at }) => at)).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it('what no longer stands beside its message, and this message brought again, is given now', () => {
    const again = run(90, 200, { knowledgePlacedAgain: new Set(['m2', 'm89']) });
    expect(handles(again).inPlay).toEqual(['m2']);
    expect(standing(again)).toContain('m89');
  });

  it('a fact whose unsettled other no longer stands brings it along, and that other alone is no reason to send anything', () => {
    const together = [['m2', 'n1']];
    const with2 = run(90, 200, { knowledge: { aboutThisPerson: [], inPlay: [item('n1', 'خبر')] }, knowledgeTogether: together });
    expect(handles(with2).inPlay.sort()).toEqual(['m2', 'n1']);
    expect(handles(run(90, 200, { knowledgeTogether: together })).inPlay).toEqual([]);
  });
});
