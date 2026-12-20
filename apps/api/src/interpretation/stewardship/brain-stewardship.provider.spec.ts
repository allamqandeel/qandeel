import type { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import { CognitiveProviderNotCoveredError } from '../../model-router/cognitive-provider-binding';
import type { StructuredBrainClient } from '../../model-router/structured-brain-client';
import { CONSOLIDATION_INSTRUCTIONS } from '../consolidation/brain-consolidation.provider';
import {
  BrainStewardshipProvider, STEWARDSHIP_INSTRUCTIONS, STEWARDSHIP_SCHEMA, buildStewardshipRequest, readStewardshipAnswer, stewardshipData,
} from './brain-stewardship.provider';
import { brainStewardshipBinding } from './stewardship-binding';
import { DEFAULT_STEWARDSHIP_TIMEOUT_MS, loadStewardshipBrainConfig, loadStewardshipMaxAsks } from './stewardship-provider.config';
import { T, U, topic, unit, world } from './stewardship-world.fixture';
import { GROUNDING_JUDGEMENTS, REASON_FOR_SIGNAL, STEWARDSHIP_PROMPT_VERSION, StewardshipProviderError, type StewardshipSignal } from './stewardship.types';

// Every sentence is synthetic. No provider is ever reached: the client is a jest function.

const A = topic(T(1), 'German course', 'learning German', [unit(U(1), 'German course started <today>'), unit(U(2), 'how was it?', { speaker: 'ASSISTANT' })]);
const B = topic(T(2), 'language class', null, [unit(U(3), 'language class monday', { hearingDoubtful: true })]);
const C = topic(T(3), 'German exam', 'an exam', [unit(U(4), 'exam')]);
const W = world([A, B, C], { relations: [{ threadId: T(3), relatedThreadId: T(1), relation: 'PART_OF', author: 'CONSOLIDATION' }] });
const DUP: StewardshipSignal = { kind: 'LIKELY_DUPLICATE', threadIds: [T(1), T(2)], cuIds: [] };
const REQUEST = buildStewardshipRequest(W, DUP);
const CONFIG = { timeoutMs: 5_000, maxOutputTokens: 900 };
const clientOf = (complete: jest.Mock): StructuredBrainClient => ({ complete } as unknown as StructuredBrainClient);
const codeOf = async (run: Promise<unknown>): Promise<string> => run.then(() => 'RESOLVED', (error) => (error instanceof StewardshipProviderError ? error.code : `OTHER:${String(error)}`));

describe('buildStewardshipRequest', () => {
  it('a duplicate shows its two topics (T1, T2) and their units; no other topic, no other unit', () => {
    expect(REQUEST.topics.map((t) => [t.ref, t.threadId])).toEqual([['T1', T(1)], ['T2', T(2)]]);
    expect(REQUEST.units.map((u) => [u.ref, u.cuId, u.topicRef, u.hearingDoubtful])).toEqual([['U1', U(1), 'T1', false], ['U2', U(2), 'T1', false], ['U3', U(3), 'T2', true]]);
    expect(REQUEST.relations).toEqual([]);
    expect(REQUEST).toMatchObject({ schemaVersion: 1, signal: 'LIKELY_DUPLICATE', pointed: [] });
  });

  it('a signal that may move units shows possible destinations (related first) by name and gist only, and the pointed refs', () => {
    const request = buildStewardshipRequest(W, { kind: 'MISATTRIBUTED_UNIT', threadIds: [T(1)], cuIds: [U(1)] });
    expect(request.topics.map((t) => t.threadId)).toEqual([T(1), T(3)]); // T2 shares no term with the pointed unit
    expect(request.units.every((u) => u.topicRef === 'T1')).toBe(true);
    expect(request.pointed).toEqual(['U1']);
    expect(request.relations).toEqual([{ topicRef: 'T2', relatedTopicRef: 'T1', relation: 'PART_OF' }]);
  });

  it('bounds each topic to its most recent units, always keeping a pointed one', () => {
    const many = topic(T(1), 'x', null, Array.from({ length: 20 }, (_, i) => unit(U(100 + i), `unit ${i}`)));
    const request = buildStewardshipRequest(world([many]), { kind: 'TWO_MATTERS', threadIds: [T(1)], cuIds: [U(100)] }, { unitsPerTopic: 5, candidateTopics: 0 });
    expect(request.units.map((u) => u.cuId)).toEqual([U(100), U(115), U(116), U(117), U(118), U(119)]);
  });
});

describe('the envelope and the static prompt', () => {
  it('shows refs only: no unit, topic or session id leaves; the data is escaped', () => {
    const data = stewardshipData(REQUEST);
    expect(data.startsWith('<stewardship_source>')).toBe(true);
    for (const secret of [T(1), T(2), U(1), A.units[0].sessionId]) expect(data).not.toContain(secret);
    expect(data).not.toContain('<today>');
  });

  it('is its own prompt, never the consolidation\'s; states the stability posture and the merge rule', () => {
    expect(STEWARDSHIP_PROMPT_VERSION).toBe('isr-01-stewardship-v4');
    expect(STEWARDSHIP_INSTRUCTIONS).not.toBe(CONSOLIDATION_INSTRUCTIONS);
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('A null act is the normal answer');
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('Similar words, a similar name or a shared theme are NEVER enough');
    expect(JSON.stringify(STEWARDSHIP_SCHEMA)).not.toContain('REINSTATE');
  });
  it('v3 (amendment 7): the GROUNDING_REVIEW instruction explains every category plainly, and that shape alone never retires', () => {
    expect(STEWARDSHIP_PROMPT_VERSION).toBe('isr-01-stewardship-v4');
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('signal GROUNDING_REVIEW');
    for (const category of GROUNDING_JUDGEMENTS) expect(STEWARDSHIP_INSTRUCTIONS).toContain(category + ':');
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('Few units, a long silence or a resemblance to another topic NEVER make a topic incorrectly established on their own');
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('Only with INCORRECTLY_ESTABLISHED may you RETIRE T1');
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('Egyptian colloquial Arabic, Modern Standard Arabic, English');
    // The schema: a categorical judgement beside the one act, nullable for every other signal.
    const schema = STEWARDSHIP_SCHEMA as { required: string[]; properties: { judgement: { anyOf: { enum?: string[] }[] } } };
    expect(schema.required).toEqual(['judgement', 'act']);
    expect(schema.properties.judgement.anyOf[0].enum).toEqual([...GROUNDING_JUDGEMENTS]);
    expect(GROUNDING_JUDGEMENTS).toEqual(['INCORRECTLY_ESTABLISHED', 'LEGITIMATE_SPARSE', 'DORMANT', 'MIXED', 'DISTINCT', 'LEGITIMATE']);
    expect(REASON_FOR_SIGNAL.GROUNDING_REVIEW).toBe('STEWARDSHIP_GROUNDING_REVIEW');
  });
});

describe('BrainStewardshipProvider', () => {
  it('ONE call: static instructions + schema, the envelope, zero retries, a bounded timeout; the answer read fence-tolerantly', async () => {
    const complete = jest.fn().mockResolvedValue({ content: '```json\n{"act":null}\n```' });
    await expect(new BrainStewardshipProvider(CONFIG, clientOf(complete)).steward(REQUEST)).resolves.toEqual({ act: null });
    expect(complete).toHaveBeenCalledTimes(1);
    const [body, options] = complete.mock.calls[0];
    expect(body).toEqual({ instructions: STEWARDSHIP_INSTRUCTIONS, schema: STEWARDSHIP_SCHEMA, data: stewardshipData(REQUEST), maxTokens: 900 });
    expect(options).toMatchObject({ timeout: 5_000, maxRetries: 0 });
  });

  it('maps failures to the content-free vocabulary; a consent refusal is its own code', async () => {
    const failing = (error: unknown) => new BrainStewardshipProvider(CONFIG, clientOf(jest.fn().mockRejectedValue(error))).steward(REQUEST);
    expect(await codeOf(failing(new CognitiveProviderNotCoveredError('OPENAI', 'NOT_COVERED')))).toBe('PROVIDER_NOT_COVERED');
    expect(await codeOf(failing(new Error('boom')))).toBe('PROVIDER_ERROR');
    expect(await codeOf(new BrainStewardshipProvider(CONFIG, clientOf(jest.fn().mockResolvedValue({ content: 'not json' }))).steward(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await codeOf(new BrainStewardshipProvider(CONFIG, clientOf(jest.fn())).steward({ ...REQUEST, units: [] }))).toBe('INVALID_STRUCTURED_OUTPUT');
  });

  it('reads one JSON object only', () => {
    expect(() => readStewardshipAnswer('[1]')).toThrow(StewardshipProviderError);
    expect(() => readStewardshipAnswer(42)).toThrow(StewardshipProviderError);
    expect(readStewardshipAnswer('{"act":{"kind":"MERGE"}}')).toEqual({ act: { kind: 'MERGE' } });
  });
});

describe('configuration and the lazy binding', () => {
  const LUNA = { MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'openai-test-only' } as NodeJS.ProcessEnv;

  it('reads the STEWARDSHIP role through the one registry, with its own prompt, timeout and effort', () => {
    expect(loadStewardshipBrainConfig(LUNA)).toMatchObject({
      provider: 'OPENAI', model: 'gpt-6-luna', reasoningEffort: 'medium', timeoutMs: DEFAULT_STEWARDSHIP_TIMEOUT_MS, maxRetries: 0, promptVersion: 'isr-01-stewardship-v4', schemaVersion: 1,
    });
    expect(loadStewardshipBrainConfig({ ...LUNA, STEWARDSHIP_REASONING_EFFORT: 'low', STEWARDSHIP_TIMEOUT_MS: '9000' } as NodeJS.ProcessEnv)).toMatchObject({ reasoningEffort: 'low', timeoutMs: 9_000 });
    expect(() => loadStewardshipBrainConfig({ ...LUNA, STEWARDSHIP_TIMEOUT_MS: '5' } as NodeJS.ProcessEnv)).toThrow('STEWARDSHIP_TIMEOUT_MS must be between 1000 and 90000.');
    expect(loadStewardshipMaxAsks({})).toBe(4);
    expect(() => loadStewardshipMaxAsks({ STEWARDSHIP_MAX_ASKS_PER_EPISODE: '9' })).toThrow();
  });

  it('creating the factory reads nothing; calling it builds the adapter (no request is sent)', () => {
    const accounting = {} as AiProviderCallAccounting;
    expect(() => brainStewardshipBinding({} as NodeJS.ProcessEnv, accounting)).not.toThrow();
    expect(() => brainStewardshipBinding({} as NodeJS.ProcessEnv, accounting)()).toThrow('MODEL_PROVIDER must be openai or deepseek.');
    expect(brainStewardshipBinding(LUNA, accounting)()).toMatchObject({ providerName: 'OPENAI', providerModel: 'gpt-6-luna', promptVersion: 'isr-01-stewardship-v4', reasoningEffort: 'medium' });
  });
});
