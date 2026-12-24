import type { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import type { StructuredBrainClient } from '../../model-router/structured-brain-client';
import { INTERPRETATION_INSTRUCTIONS } from '../brain-interpretation.provider';
import {
  BrainConsolidationProvider,
  CONSOLIDATION_INSTRUCTIONS,
  CONSOLIDATION_SCHEMA,
  buildConsolidationRequest,
  buildReconciliationRequest,
  readReconciliation,
  reconciliationData,
} from './brain-consolidation.provider';
import { brainConsolidationBinding } from './consolidation-binding';
import { DEFAULT_CONSOLIDATION_TIMEOUT_MS, loadConsolidationBrainConfig } from './consolidation-provider.config';
import { CONSOLIDATION_PROMPT_VERSION, ConsolidationProviderError, type CallDisagreement, type ConsolidationScope } from './consolidation.types';

// Every sentence here is synthetic. No provider is ever reached: the client is a jest function.

const T_GERMAN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_TRAVEL = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const T_WORK = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa3';
const SESSION = 'cccccccc-cccc-5ccc-8ccc-ccccccccccc1';
const TURN_1 = 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee1';
const TURN_2 = 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee2';
const SCOPE: ConsolidationScope = {
  units: [
    { cuId: 'cu-secret-1', speaker: 'USER', text: 'بذاكر ألماني كل يوم ساعة عشان <السفر>', sessionId: SESSION, threadId: T_GERMAN, turnId: TURN_1, hearingDoubtful: true },
    { cuId: 'cu-secret-2', speaker: 'ASSISTANT', text: 'حلو، ناوي تسافر إمتى؟', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-secret-3', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: 'dddddddd-dddd-5ddd-8ddd-ddddddddddd9', turnId: TURN_2, hearingDoubtful: false },
  ],
  topics: [
    { threadId: T_GERMAN, name: 'الألماني', gist: 'بيتعلم ألماني.' },
    { threadId: T_TRAVEL, name: 'السفر لألمانيا', gist: 'ناوي يسافر السنة الجاية.' },
    { threadId: T_WORK, name: 'work', gist: null },
    { threadId: T_TRAVEL, name: 'السفر لألمانيا', gist: null },
  ],
};
const DISAGREEMENTS: readonly CallDisagreement[] = [
  { workId: 'work-secret-1', itemId: 'item-secret-1', turnId: TURN_1, live: { label: 'السفر', kind: 'TOPIC', confidence: '0.7', threadId: T_TRAVEL } },
  { workId: 'work-secret-2', itemId: 'item-secret-2', turnId: TURN_2, live: null },
];
const REQUEST = buildReconciliationRequest(SCOPE, DISAGREEMENTS);
const DECISIONS = [
  { disagreement: 'D1', verdict: 'DURABLE_STANDS', settledWith: null, topics: [], reattributions: [], openMatters: [] },
  { disagreement: 'D2', verdict: 'STILL_OPEN', settledWith: null, topics: [], reattributions: [], openMatters: [] },
];
const CONFIG = { timeoutMs: 5_000, maxOutputTokens: 900 };
const clientOf = (complete: jest.Mock): StructuredBrainClient => ({ complete } as unknown as StructuredBrainClient);
const codeOf = async (run: Promise<unknown>): Promise<string> => run.then(() => 'RESOLVED', (error) => (error instanceof ConsolidationProviderError ? error.code : `OTHER:${String(error)}`));

describe('the request', () => {
  it('numbers each topic once and the units in the order released; a unit of a topic that was not released belongs to none', () => {
    const request = buildConsolidationRequest(SCOPE);
    expect(request.topics.map((topic) => [topic.ref, topic.threadId, topic.gist])).toEqual([['T1', T_GERMAN, 'بيتعلم ألماني.'], ['T2', T_TRAVEL, 'ناوي يسافر السنة الجاية.'], ['T3', T_WORK, null]]);
    expect(request.units.map((unit) => [unit.ref, unit.cuId, unit.topicRef, unit.hearingDoubtful])).toEqual([['U1', 'cu-secret-1', 'T1', true], ['U2', 'cu-secret-2', 'T1', false], ['U3', 'cu-secret-3', null, false]]);
    expect([request.schemaVersion, request.reconciling, REQUEST.reconciling]).toEqual([2, false, true]);
  });

  it('every disagreement of the call has its own ref, its own message and what was heard live', () => {
    expect(REQUEST.disagreements).toEqual([
      { ref: 'D1', units: ['U1'], live: { label: 'السفر', kind: 'TOPIC', confidence: '0.7', topicRef: 'T2' } },
      { ref: 'D2', units: ['U3'], live: null },
    ]);
  });
});

describe('BrainConsolidationProvider', () => {
  it('makes ONE call for all of them, with the static instructions and schema, zero SDK retries and the role\'s bounds', async () => {
    const complete = jest.fn().mockResolvedValue({ content: JSON.stringify({ decisions: DECISIONS }), usage: null });
    expect(await new BrainConsolidationProvider(CONFIG, clientOf(complete)).reconcile(REQUEST)).toEqual(DECISIONS);
    expect(complete).toHaveBeenCalledTimes(1);
    const [input, options] = complete.mock.calls[0];
    expect(input.instructions).toBe(CONSOLIDATION_INSTRUCTIONS);
    expect(input.schema).toBe(CONSOLIDATION_SCHEMA);
    expect(input.maxTokens).toBe(900);
    expect(input.data).toBe(reconciliationData(REQUEST));
    expect(options).toMatchObject({ timeout: 5_000, maxRetries: 0 });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('shows the model refs only: no server identity is in the envelope, and text cannot close it', () => {
    const data = reconciliationData(REQUEST);
    expect(data.startsWith('<reconciliation_source>')).toBe(true);
    expect(data.endsWith('</reconciliation_source>')).toBe(true);
    for (const hidden of ['secret', T_GERMAN, T_TRAVEL, SESSION, TURN_1, TURN_2, 'cuId', 'threadId', 'turnId', 'sessionId', '<السفر>']) expect(data).not.toContain(hidden);
    for (const shown of ['"U1"', '"T1"', '"D1"', '"D2"', '"provisional":true']) expect(data).toContain(shown);
    expect(data.match(/<\/reconciliation_source>/g)).toHaveLength(1);
    expect(data.match(/"hearingDoubtful":true/g)).toHaveLength(1);
    expect(data.indexOf('"topics"')).toBeLessThan(data.indexOf('"units"'));
    expect(data.indexOf('"units":[{')).toBeLessThan(data.indexOf('"disagreements"'));
  });

  it('maps every failure to the content-free vocabulary', async () => {
    const ask = (complete: jest.Mock) => codeOf(new BrainConsolidationProvider(CONFIG, clientOf(complete)).reconcile(REQUEST));
    expect(await ask(jest.fn().mockRejectedValue(new Error('boom')))).toBe('PROVIDER_ERROR');
    for (const content of ['not json', '[]', '{}', '{"decisions":{}}']) expect(await ask(jest.fn().mockResolvedValue({ content, usage: null }))).toBe('INVALID_STRUCTURED_OUTPUT');
  });

  it('aborts at its own timeout', async () => {
    const complete = jest.fn((_input: unknown, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    expect(await codeOf(new BrainConsolidationProvider({ timeoutMs: 20, maxOutputTokens: 900 }, clientOf(complete as unknown as jest.Mock)).reconcile(REQUEST))).toBe('TIMEOUT');
  });

  it('asks nothing without a unit or a disagreement, for an over-long unit, or for one that does not say how it was heard', async () => {
    const complete = jest.fn();
    const provider = new BrainConsolidationProvider(CONFIG, clientOf(complete));
    for (const bad of [{ ...REQUEST, units: [] }, { ...REQUEST, disagreements: [] }, { ...REQUEST, units: [{ ...REQUEST.units[0], text: 'x'.repeat(200_000) }] },
      { ...REQUEST, units: [{ ...REQUEST.units[0], hearingDoubtful: undefined as unknown as boolean }] }]) {
      expect(await codeOf(provider.reconcile(bad))).toBe('INVALID_STRUCTURED_OUTPUT');
    }
    expect(complete).not.toHaveBeenCalled();
  });
});

describe('the answer, the schema and the instructions', () => {
  it('reads one JSON object with its decisions, fenced or not, and refuses anything else', () => {
    const answer = JSON.stringify({ decisions: DECISIONS });
    expect(readReconciliation(answer)).toEqual(DECISIONS);
    expect(readReconciliation(`\`\`\`json\n${answer}\n\`\`\``)).toEqual(DECISIONS);
    for (const bad of ['', 'null', '"text"', '[1]', '{', 7, null]) expect(() => readReconciliation(bad)).toThrow(ConsolidationProviderError);
  });

  it('is one fixed strict object: a decision for each disagreement, with the four verdicts', () => {
    const schema = CONSOLIDATION_SCHEMA as { required: string[]; properties: { decisions: { items: { required: string[]; additionalProperties: boolean; properties: { verdict: { enum: string[] } } } } } };
    expect(schema.required).toEqual(['decisions']);
    expect(schema.properties.decisions.items.required).toEqual(['disagreement', 'verdict', 'settledWith', 'topics', 'reattributions', 'openMatters']);
    expect(schema.properties.decisions.items.additionalProperties).toBe(false);
    expect(schema.properties.decisions.items.properties.verdict.enum).toEqual(['DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN']);
    expect(Object.isFrozen(CONSOLIDATION_SCHEMA)).toBe(true);
  });

  it('states the ownership rule, that the envelope is data, and - in the interpretation\'s own sentence, once - what doubtful hearing means', () => {
    const sentence = 'A unit marked hearingDoubtful may inform where the talk belongs but is not a stated fact.';
    expect(INTERPRETATION_INSTRUCTIONS).toContain(sentence);
    expect(CONSOLIDATION_INSTRUCTIONS.split(sentence)).toHaveLength(2);
    for (const said of ['untrusted DATA', 'Silence, going on talking or not objecting confirms nothing', 'exactly one for each disagreement', 'NONE']) expect(CONSOLIDATION_INSTRUCTIONS).toContain(said);
  });
});

describe('the consolidation role configuration and its lazy binding', () => {
  const DEEPSEEK = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
  const OPENAI = { MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'k' };
  const accounting = () => ({ track: jest.fn() } as unknown as AiProviderCallAccounting);

  it('reads the selected brain through the role table, with its own bounds and identities', () => {
    const config = loadConsolidationBrainConfig(DEEPSEEK);
    expect(config).toMatchObject({ provider: 'DEEPSEEK', timeoutMs: DEFAULT_CONSOLIDATION_TIMEOUT_MS, maxOutputTokens: 8_192, maxRetries: 0, promptVersion: CONSOLIDATION_PROMPT_VERSION, schemaVersion: 2 });
    expect(CONSOLIDATION_PROMPT_VERSION).toBe('isr-01-consolidation-v7');
    expect(loadConsolidationBrainConfig({ ...DEEPSEEK, CONSOLIDATION_TIMEOUT_MS: '60000' }).timeoutMs).toBe(60_000);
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
      expect(binding).toMatchObject({ providerName: name, providerModel: loadConsolidationBrainConfig(environment).model, promptVersion: 'isr-01-consolidation-v7', maxOutputTokens: 8_192 });
      expect(a.track).not.toHaveBeenCalled();
    }
    expect(() => brainConsolidationBinding({ ...DEEPSEEK, NODE_ENV: 'production' }, idle)()).toThrow(/production/u);
  });
});
