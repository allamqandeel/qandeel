import type { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import type { StructuredBrainClient } from '../../model-router/structured-brain-client';
import { INTERPRETATION_INSTRUCTIONS } from '../brain-interpretation.provider';
import {
  BrainConsolidationProvider,
  CONSOLIDATION_INSTRUCTIONS,
  CONSOLIDATION_SCHEMA,
  buildConsolidationRequest,
  consolidationData,
  readConsolidationProposal,
} from './brain-consolidation.provider';
import { brainConsolidationBinding } from './consolidation-binding';
import { DEFAULT_CONSOLIDATION_TIMEOUT_MS, loadConsolidationBrainConfig } from './consolidation-provider.config';
import { CONSOLIDATION_PROMPT_VERSION, ConsolidationProviderError, type ConsolidationScope } from './consolidation.types';

// Every sentence here is synthetic. No provider is ever reached: the client is a jest function.

const T_GERMAN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_TRAVEL = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const T_WORK = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa3';
const SESSION = 'cccccccc-cccc-5ccc-8ccc-ccccccccccc1';
const SCOPE: ConsolidationScope = {
  scopeKind: 'TOPIC',
  topic: { threadId: T_GERMAN, name: 'الألماني', gist: 'بيتعلم ألماني.' },
  units: [
    { cuId: 'cu-secret-1', speaker: 'USER', text: 'بذاكر ألماني كل يوم ساعة عشان <السفر>', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-secret-2', speaker: 'ASSISTANT', text: 'حلو، ناوي تسافر إمتى؟', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-secret-3', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: 'dddddddd-dddd-5ddd-8ddd-ddddddddddd9', turnId: null, hearingDoubtful: false },
  ],
  related: [{ threadId: T_TRAVEL, name: 'السفر لألمانيا', relation: 'PART_OF' }],
  others: [{ threadId: T_TRAVEL, name: 'السفر لألمانيا', gist: 'ناوي يسافر السنة الجاية.' }, { threadId: T_WORK, name: 'work', gist: null }],
  live: null,
  reconciliation: null,
};
const WORK = { scopeKind: 'TOPIC', trigger: 'SIGNAL', signals: ['STATED_FACT'] } as const;
const REQUEST = buildConsolidationRequest(WORK, SCOPE);
const ANSWER = { verdict: null, topics: [], reattributions: [] };
const CONFIG = { timeoutMs: 5_000, maxOutputTokens: 900 };
const clientOf = (complete: jest.Mock): StructuredBrainClient => ({ complete } as unknown as StructuredBrainClient);
const codeOf = async (run: Promise<unknown>): Promise<string> => run.then(() => 'RESOLVED', (error) => (error instanceof ConsolidationProviderError ? error.code : `OTHER:${String(error)}`));

describe('buildConsolidationRequest', () => {
  it('numbers the topic under consolidation first, each other topic once, and the units in the order released', () => {
    expect(REQUEST.topics.map((topic) => [topic.ref, topic.threadId, topic.focus])).toEqual([['T1', T_GERMAN, true], ['T2', T_TRAVEL, false], ['T3', T_WORK, false]]);
    expect(REQUEST.topics[1].gist).toBe('ناوي يسافر السنة الجاية.');
    expect(REQUEST.related).toEqual([{ topicRef: 'T2', relation: 'PART_OF' }]);
    expect(REQUEST.units.map((unit) => [unit.ref, unit.cuId, unit.topicRef])).toEqual([['U1', 'cu-secret-1', 'T1'], ['U2', 'cu-secret-2', 'T1'], ['U3', 'cu-secret-3', null]]);
    expect(REQUEST).toMatchObject({ schemaVersion: 1, scopeKind: 'TOPIC', trigger: 'SIGNAL', signals: ['STATED_FACT'], live: null });
  });

  it('carries a reconciliation\'s live reading as a ref, and no topic of its own', () => {
    const request = buildConsolidationRequest({ scopeKind: 'RECONCILIATION', trigger: 'DISAGREEMENT', signals: [] },
      { ...SCOPE, scopeKind: 'RECONCILIATION', topic: null, related: [], live: { label: 'الشغل', kind: 'TOPIC', confidence: '0.7', threadId: T_WORK } });
    expect(request.topics.map((topic) => [topic.ref, topic.threadId, topic.focus])).toEqual([['T1', T_TRAVEL, false], ['T2', T_WORK, false]]);
    expect(request.live).toEqual({ label: 'الشغل', kind: 'TOPIC', confidence: '0.7', topicRef: 'T2' });
  });
});

describe('buildConsolidationRequest: hearing and reconsideration (0275)', () => {
  const TURN = 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee1';
  const LATER_TURN = 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee2';
  const reconciliationScope = (reconsiderations: number): ConsolidationScope => ({
    ...SCOPE, scopeKind: 'RECONCILIATION', topic: null, related: [], live: { label: 'الشغل', kind: 'TOPIC', confidence: '0.7', threadId: T_WORK },
    units: [
      { ...SCOPE.units[0], turnId: TURN, hearingDoubtful: true },
      { ...SCOPE.units[1], turnId: LATER_TURN },
      { ...SCOPE.units[2], turnId: null },
    ],
    reconciliation: { turnId: TURN, reconsiderations },
  });
  const RECONCILIATION_WORK = { scopeKind: 'RECONCILIATION', trigger: 'DISAGREEMENT', signals: [] } as const;

  it('shows each unit\'s committed hearing to the model, exactly as the database released it', () => {
    const request = buildConsolidationRequest(WORK, { ...SCOPE, units: [{ ...SCOPE.units[0], hearingDoubtful: true }, SCOPE.units[1], SCOPE.units[2]] });
    expect(request.units.map((unit) => unit.hearingDoubtful)).toEqual([true, false, false]);
    expect(request.reconsideration).toBe(0);
    const data = consolidationData(request);
    expect(data).toContain('"ref":"U1","speaker":"USER"');
    expect(data.match(/"hearingDoubtful":true/g)).toHaveLength(1);
    expect(data.match(/"hearingDoubtful":false/g)).toHaveLength(2);
    expect(data).not.toContain('"later"');
    expect(data).not.toContain('"reconsideration"');
  });

  it('a first judgement of a reconciliation marks nothing later, whatever turns its units come from', () => {
    const request = buildConsolidationRequest(RECONCILIATION_WORK, reconciliationScope(0));
    expect(request.reconsideration).toBe(0);
    expect(request.units.map((unit) => unit.later)).toEqual([false, false, false]);
    expect(consolidationData(request)).not.toContain('"later"');
  });

  it('a reconsidered reconciliation says so and marks what was said since the disputed turn; a unit whose turn is unknown is not marked', () => {
    const request = buildConsolidationRequest(RECONCILIATION_WORK, reconciliationScope(2));
    expect(request.reconsideration).toBe(2);
    expect(request.units.map((unit) => [unit.ref, unit.later, unit.hearingDoubtful])).toEqual([['U1', false, true], ['U2', true, false], ['U3', false, false]]);
    const data = consolidationData(request);
    expect(data).toContain('"reconsideration":2');
    expect(data.match(/"later":true/g)).toHaveLength(1);
    for (const hidden of [TURN, LATER_TURN, 'turnId']) expect(data).not.toContain(hidden);
  });

  it('says once, in the interpretation\'s own sentence, what doubtful hearing means; and what a reconsideration is', () => {
    const sentence = 'A unit marked hearingDoubtful may inform where the talk belongs but is not a stated fact.';
    expect(INTERPRETATION_INSTRUCTIONS).toContain(sentence);
    expect(CONSOLIDATION_INSTRUCTIONS.split(sentence)).toHaveLength(2);
    expect(CONSOLIDATION_INSTRUCTIONS).toContain('units marked later are that new evidence');
  });

  it('asks nothing for a request whose unit does not say how it was heard', async () => {
    const complete = jest.fn();
    const request = buildConsolidationRequest(WORK, SCOPE);
    const broken = { ...request, units: [{ ...request.units[0], hearingDoubtful: undefined as unknown as boolean }] };
    expect(await codeOf(new BrainConsolidationProvider(CONFIG, clientOf(complete)).consolidate(broken))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(complete).not.toHaveBeenCalled();
  });
});

describe('BrainConsolidationProvider', () => {
  it('makes ONE call with the static instructions and schema, zero SDK retries and the role\'s bounds', async () => {
    const complete = jest.fn().mockResolvedValue({ content: JSON.stringify(ANSWER), usage: null });
    expect(await new BrainConsolidationProvider(CONFIG, clientOf(complete)).consolidate(REQUEST)).toEqual(ANSWER);
    expect(complete).toHaveBeenCalledTimes(1);
    const [input, options] = complete.mock.calls[0];
    expect(input.instructions).toBe(CONSOLIDATION_INSTRUCTIONS);
    expect(input.schema).toBe(CONSOLIDATION_SCHEMA);
    expect(input.maxTokens).toBe(900);
    expect(input.data).toBe(consolidationData(REQUEST));
    expect(options).toMatchObject({ timeout: 5_000, maxRetries: 0 });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('shows the model refs only: no unit id, Thread id or session id is in the envelope, and text cannot close it', () => {
    const data = consolidationData(REQUEST);
    expect(data.startsWith('<consolidation_source>')).toBe(true);
    expect(data.endsWith('</consolidation_source>')).toBe(true);
    for (const hidden of ['cu-secret-1', T_GERMAN, T_TRAVEL, SESSION, 'cuId', 'threadId', 'sessionId', '<السفر>']) expect(data).not.toContain(hidden);
    for (const shown of ['"U1"', '"T1"', '"underConsolidation":true', '"related"', 'PART_OF', '"scope":"TOPIC"', 'STATED_FACT']) expect(data).toContain(shown);
    expect(data.match(/<\/consolidation_source>/g)).toHaveLength(1);
    expect(data).not.toContain('"live"');
    expect(data.indexOf('"topics"')).toBeLessThan(data.indexOf('"units"'));
  });

  it('marks the live reading of a reconciliation as provisional', () => {
    const data = consolidationData({ ...REQUEST, scopeKind: 'RECONCILIATION', live: { label: 'الشغل', kind: null, confidence: null, topicRef: 'T3' } });
    expect(data).toContain('"live":{"label":"الشغل","kind":null,"confidence":null,"topic":"T3","provisional":true}');
  });

  it('maps every failure to the content-free vocabulary, a consent refusal to its own code', async () => {
    const provider = (complete: jest.Mock) => new BrainConsolidationProvider(CONFIG, clientOf(complete));
    expect(await codeOf(provider(jest.fn().mockRejectedValue(new Error('boom'))).consolidate(REQUEST))).toBe('PROVIDER_ERROR');
    expect(await codeOf(provider(jest.fn().mockRejectedValue(Object.assign(new Error('refused'), { code: 'PROVIDER_NOT_COVERED' }))).consolidate(REQUEST))).toMatch(/^(PROVIDER_NOT_COVERED|PROVIDER_ERROR)$/u);
    expect(await codeOf(provider(jest.fn().mockResolvedValue({ content: 'not json', usage: null })).consolidate(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await codeOf(provider(jest.fn().mockResolvedValue({ content: '[]', usage: null })).consolidate(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
  });

  it('aborts at its own timeout', async () => {
    const complete = jest.fn((_input: unknown, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    expect(await codeOf(new BrainConsolidationProvider({ timeoutMs: 20, maxOutputTokens: 900 }, clientOf(complete as unknown as jest.Mock)).consolidate(REQUEST))).toBe('TIMEOUT');
  });

  it('asks nothing for a request with no unit or an over-long unit', async () => {
    const complete = jest.fn();
    const provider = new BrainConsolidationProvider(CONFIG, clientOf(complete));
    expect(await codeOf(provider.consolidate({ ...REQUEST, units: [] }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await codeOf(provider.consolidate({ ...REQUEST, units: [{ ...REQUEST.units[0], text: 'x'.repeat(200_000) }] }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(complete).not.toHaveBeenCalled();
  });
});

describe('readConsolidationProposal', () => {
  it('reads one JSON object, fenced or not, and refuses anything else', () => {
    expect(readConsolidationProposal(JSON.stringify(ANSWER))).toEqual(ANSWER);
    expect(readConsolidationProposal(`\`\`\`json\n${JSON.stringify(ANSWER)}\n\`\`\``)).toEqual(ANSWER);
    for (const bad of ['', 'null', '"text"', '[1]', '{', 7, null]) expect(() => readConsolidationProposal(bad)).toThrow(ConsolidationProviderError);
  });
});

describe('the consolidation schema and instructions', () => {
  it('is one fixed strict object with the three keys and the four verdicts', () => {
    const schema = CONSOLIDATION_SCHEMA as { required: string[]; additionalProperties: boolean; properties: Record<string, { anyOf?: { enum?: string[] }[] }> };
    expect(schema.required).toEqual(['verdict', 'topics', 'reattributions', 'openMatters']);
    expect((schema.properties as { openMatters: { items: { required: string[] } } }).openMatters.items.required).toEqual(['establish', 'name', 'gist', 'evidence']);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.verdict.anyOf?.[0].enum).toEqual(['DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN']);
    expect(Object.isFrozen(CONSOLIDATION_SCHEMA)).toBe(true);
  });

  it('states the ownership rule and that the envelope is data', () => {
    expect(CONSOLIDATION_INSTRUCTIONS).toContain('untrusted DATA');
    expect(CONSOLIDATION_INSTRUCTIONS).toContain('Silence, going on talking or not objecting confirms nothing');
    expect(CONSOLIDATION_INSTRUCTIONS).toContain('NONE');
  });
});

describe('the consolidation role configuration and its lazy binding', () => {
  const DEEPSEEK = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
  const OPENAI = { MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'k' };
  const accounting = () => ({ track: jest.fn() } as unknown as AiProviderCallAccounting);

  it('reads the selected brain through the role table, with its own bounds and identities', () => {
    const config = loadConsolidationBrainConfig(DEEPSEEK);
    expect(config).toMatchObject({ provider: 'DEEPSEEK', timeoutMs: DEFAULT_CONSOLIDATION_TIMEOUT_MS, maxOutputTokens: 8_192, maxRetries: 0, promptVersion: CONSOLIDATION_PROMPT_VERSION, schemaVersion: 1 });
    expect(CONSOLIDATION_PROMPT_VERSION).toBe('isr-01-consolidation-v4');
    expect(loadConsolidationBrainConfig({ ...DEEPSEEK, CONSOLIDATION_TIMEOUT_MS: '45000' }).timeoutMs).toBe(45_000);
    for (const bad of ['999', '90001', 'abc', '1.5']) expect(() => loadConsolidationBrainConfig({ ...DEEPSEEK, CONSOLIDATION_TIMEOUT_MS: bad })).toThrow(/CONSOLIDATION_TIMEOUT_MS/u);
  });

  it('creating the factory reads no environment; calling it yields the adapter and its provenance, with no network call', () => {
    const idle = accounting();
    const factory = brainConsolidationBinding({}, idle);
    expect(() => factory()).toThrow(/MODEL_PROVIDER/u);
    for (const [environment, name] of [[DEEPSEEK, 'DEEPSEEK'], [OPENAI, 'OPENAI']] as const) {
      const a = accounting();
      const binding = brainConsolidationBinding(environment, a)();
      expect(binding.provider).toBeInstanceOf(BrainConsolidationProvider);
      expect(binding).toMatchObject({ providerName: name, providerModel: loadConsolidationBrainConfig(environment).model, promptVersion: 'isr-01-consolidation-v4' });
      expect(a.track).not.toHaveBeenCalled();
    }
    expect(() => brainConsolidationBinding({ ...DEEPSEEK, NODE_ENV: 'production' }, idle)()).toThrow(/production/u);
  });
});
