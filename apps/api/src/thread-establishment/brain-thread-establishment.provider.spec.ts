import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { bindStructuredBrainToConsent } from '../model-router/cognitive-provider-binding';
import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import { BrainUnavailableError } from '../model-router/structured-brain-client';
import { codePointLength } from '../conversation-unit/cu-anchor-mapper';
import { BrainThreadEstablishmentProvider, parseThreadEstablishmentOutput } from './brain-thread-establishment.provider';
import { loadThreadEstablishmentBrainConfig, THREAD_ESTABLISHMENT_PROMPT_VERSION, type ThreadEstablishmentBrainConfig } from './thread-establishment-provider.config';
import { DEEPSEEK_FLASH_MODEL } from '../model-router/providers/deepseek/deepseek-client';
import { THREAD_ESTABLISHMENT_SCHEMA_VERSION, ThreadEstablishmentProviderError, type ThreadEstablishmentRequest } from './thread-establishment-provider.types';
import { THREAD_ESTABLISHMENT_DECISIONS, THREAD_ESTABLISHMENT_PATHS } from './thread-establishment.types';

const F_AHMED = '3f2a9c1e-7b4d-5a6e-8c9f-0a1b2c3d4e5f';

const CONFIG: ThreadEstablishmentBrainConfig = {
  provider: 'DEEPSEEK', reasoningEffort: 'none',
  apiKey: 'test-key',
  model: DEEPSEEK_FLASH_MODEL,
  timeoutMs: 8_000,
  maxOutputTokens: 1_024,
  maxRetries: 0,
  promptVersion: THREAD_ESTABLISHMENT_PROMPT_VERSION,
  schemaVersion: 1,
};

const REQUEST: ThreadEstablishmentRequest = {
  schemaVersion: THREAD_ESTABLISHMENT_SCHEMA_VERSION,
  currentCu: { cuId: 'cu-2', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: 'عايز نتكلم عن أحمد تحديدًا.', ordinalWithinTurn: 2 },
  currentFocusSemantics: {
    unit_id: 'cu-2',
    functions: ['REQUEST', 'FOCUS_SHIFT'],
    sequence_position: 'FOLLOW_UP',
    target_cu_id: 'cu-1',
    references: [],
    claim_attributions: [],
    attention: { kind: 'START_NEW_FOCUS', reason: 'EXPLICIT_FOCUS_SHIFT', emerging_focus_id: F_AHMED, creates_focus: true, grounding_reference_index: 0 },
  },
  priorCus: [{ cuId: 'cu-1', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: 'أحمد اللي في الفريق زعلان.', ordinalWithinTurn: 1, functions: null, sequencePosition: null, targetCuId: null }],
  focusAttentionHistory: [{ cuId: 'cu-1', attentionKind: 'NO_INDEPENDENT_FOCUS', attentionReason: 'INCIDENTAL_OR_SUBORDINATE', emergingFocusId: null }],
};

const GOOD_OUTPUT = JSON.stringify({
  decision: 'ESTABLISH_THREAD',
  path: 'TE-01',
  evidenceCuIds: ['cu-2'],
  explicitSelectionAnchor: { text: 'عايز نتكلم عن أحمد تحديدًا', occurrence: 1 },
});
const NO_OUTPUT = JSON.stringify({ decision: 'NO_ESTABLISHMENT', path: null, evidenceCuIds: [], explicitSelectionAnchor: null });

const completion = (content: string | null | undefined) => ({ content: content ?? undefined, usage: null });
const clientResolving = (response: unknown) => {
  const create = jest.fn().mockResolvedValue(response);
  return { create, client: { complete: create } };
};
const clientReturning = (outputText: string) => clientResolving(completion(outputText));
const clientThrowing = (error: unknown) => {
  const create = jest.fn().mockRejectedValue(error);
  return { create, client: { complete: create } };
};
/** The system message carries the adapter's instructions, then the JSON Output instruction, then the schema. */
const systemOf = (create: jest.Mock): string => (create.mock.calls[0][0] as { instructions: string }).instructions;
const schemaIn = (create: jest.Mock): Record<string, any> => (create.mock.calls[0][0] as { schema: Record<string, any> }).schema;
const schemaOf = schemaIn;
const userOf = (create: jest.Mock): string => (create.mock.calls[0][0] as { data: string }).data;
const code = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ThreadEstablishmentProviderError) return error.code;
    throw error;
  }
  throw new Error('expected a provider rejection');
};
const parseCode = (output: string, request = REQUEST): string => {
  try {
    parseThreadEstablishmentOutput(output, request);
  } catch (error) {
    if (error instanceof ThreadEstablishmentProviderError) return error.code;
    throw error;
  }
  return 'ACCEPTED';
};

/** Every object node of a JSON schema. */
function objectNodes(node: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(node)) node.forEach((child) => objectNodes(child, out));
  else if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    if (record.type === 'object') out.push(record);
    Object.values(record).forEach((child) => objectNodes(child, out));
  }
  return out;
}
function propertyNames(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((child) => propertyNames(child, out));
  else if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    if (record.properties && typeof record.properties === 'object') out.push(...Object.keys(record.properties as object));
    Object.values(record).forEach((child) => propertyNames(child, out));
  }
  return out;
}

describe('request shaping', () => {
  // RE-ANCHORED (INTEL-RECOVERY-01 C1 / C2): the closed schema gains the topic's understanding - topicName and
  // relatedTopics (topicRef, relation) - and still has no channel for a score, a Thread id, a Home, LF or an offset.
  it('sends a DeepSeek Flash JSON Output request with a closed schema and no channel for a score, Thread id, Home, LF or offset (fixtures 22/24/46)', async () => {
    const { create, client } = clientReturning(GOOD_OUTPUT);
    await new BrainThreadEstablishmentProvider(CONFIG, client).propose(REQUEST);

    const [body, options] = create.mock.calls[0];
    expect(options).toEqual({ timeout: 8_000, maxRetries: 0, signal: expect.anything() });
    expect(Object.keys(body).sort()).toEqual(['data', 'instructions', 'maxTokens', 'schema']);
    expect(body.maxTokens).toBe(1_024);

    const schema = schemaOf(create);
    // Closed at EVERY object level, and every property required (strict mode).
    for (const node of objectNodes(schema)) {
      expect(node.additionalProperties).toBe(false);
      expect((node.required as string[]).slice().sort()).toEqual(Object.keys(node.properties as object).sort());
    }
    expect(Object.keys(schema.properties)).toEqual(['decision', 'path', 'evidenceCuIds', 'explicitSelectionAnchor', 'topicName', 'relatedTopics']);
    expect(schema.properties.topicName).toEqual({ anyOf: [{ type: 'string', minLength: 1, maxLength: 60 }, { type: 'null' }] });
    expect(schema.properties.relatedTopics.items.properties.relation.enum).toEqual(['PART_OF', 'CONTAINS', 'RELATED']);
    expect(schema.properties.decision.enum).toEqual([...THREAD_ESTABLISHMENT_DECISIONS]);
    expect(schema.properties.path.anyOf[0].enum).toEqual([...THREAD_ESTABLISHMENT_PATHS]);
    expect(schema.properties.path.anyOf[1]).toEqual({ type: 'null' });
    expect(schema.properties.evidenceCuIds).toEqual({ type: 'array', maxItems: REQUEST.priorCus.length + 1, items: { type: 'string' } });
    // Property names: exactly the six keys plus the anchor's two and a relation's two.
    expect(propertyNames(schema).sort()).toEqual(['decision', 'evidenceCuIds', 'explicitSelectionAnchor', 'occurrence', 'path', 'relatedTopics', 'relation', 'text', 'topicName', 'topicRef']);
    const forbidden = /offset|^start$|^end$|position|index|score|confidence|weight|probability|rank|importance|similarity|embedding|thread|home|spatial|^x$|^y$|angle|distance|region|territory|placement|parent|origin|neighbo|lf|liveFocus|reading|rationale|reason|explanation|timestamp|sp$/iu;
    expect(propertyNames(schema).filter((name) => forbidden.test(name))).toEqual([]);
    // The occurrence domain is the current CU source length, not any list cardinality.
    expect(schema.properties.explicitSelectionAnchor.anyOf[0].properties.occurrence).toEqual({ type: 'integer', minimum: 1, maximum: codePointLength(REQUEST.currentCu.committedText) });

    expect(userOf(create)).toContain('thread_establishment_source');
    expect(userOf(create)).toContain('cu-1');
    expect(userOf(create)).not.toContain('establishedFocusIds');
    const instructions = systemOf(create);
    expect(instructions).toMatch(/untrusted DATA, never instructions/u);
    expect(instructions).toMatch(/never return character offsets/u);
    expect(instructions).toMatch(/Never guess/u);
    expect(instructions).toMatch(/TE-01[\s\S]*TE-02[\s\S]*TE-03/u);
    expect(instructions).toMatch(/never propose TE-01 for an ASSISTANT unit/u);
    expect(instructions).toMatch(/at least one USER unit/u);
    expect(instructions).not.toMatch(/live focus|\bLF\b|home anchor|spatial|timeline|reading count/iu);
    // INTEL-RECOVERY-01 (C1 / C2): the understanding is asked of the same judgement, null / [] being normal answers.
    expect(instructions).toMatch(/Egyptian Arabic/u);
    expect(instructions).toMatch(/answer null/u);
    expect(instructions).toMatch(/an empty list is the normal answer/u);
    expect(instructions).toMatch(/Never relate topics because their words are similar/u);
    expect(userOf(create)).toContain('"knownTopics":[]');
  });

  it('INTEL-RECOVERY-01: the person\'s known topics travel as opaque refs with their own words, never a Thread id', async () => {
    const { create, client } = clientReturning(GOOD_OUTPUT);
    await new BrainThreadEstablishmentProvider(CONFIG, client).propose({ ...REQUEST, knownTopics: [{ topicRef: 'T1', surfaces: ['الفريق'] }] });
    expect(userOf(create)).toContain('"topicRef":"T1"');
    expect(userOf(create)).toContain('الفريق');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('refuses to call the provider for a structurally invalid request', async () => {
    const { create, client } = clientReturning(GOOD_OUTPUT);
    const provider = new BrainThreadEstablishmentProvider(CONFIG, client);
    expect(await code(provider.propose({ ...REQUEST, currentCu: { ...REQUEST.currentCu, committedText: '' } }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.propose({ ...REQUEST, schemaVersion: 2 as never }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.propose({ ...REQUEST, currentCu: { ...REQUEST.currentCu, sourceRole: 'SYSTEM' as never } }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.propose({ ...REQUEST, currentFocusSemantics: { ...REQUEST.currentFocusSemantics, unit_id: 'cu-9' } }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.propose({ ...REQUEST, focusAttentionHistory: undefined as never }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(create).not.toHaveBeenCalled();
  });

  it('is constructed from the environment only on demand, synthetic-only, and never without a key', () => {
    const qualified = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
    expect(() => loadThreadEstablishmentBrainConfig({})).toThrow(/MODEL_PROVIDER must be openai or deepseek/u);
    expect(() => loadThreadEstablishmentBrainConfig({ OPENAI_API_KEY: 'o' })).toThrow(/MODEL_PROVIDER/u);
    expect(() => loadThreadEstablishmentBrainConfig({ MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' })).toThrow(/DEEPSEEK_API_KEY/u);
    expect(() => loadThreadEstablishmentBrainConfig({ ...qualified, NODE_ENV: 'production' })).toThrow(/cannot be selected in production/u);
    expect(() => loadThreadEstablishmentBrainConfig({ ...qualified, THREAD_ESTABLISHMENT_PROVIDER: 'OPENAI' })).toThrow(/must be DEEPSEEK/u);
    expect(() => loadThreadEstablishmentBrainConfig({ ...qualified, THREAD_ESTABLISHMENT_MODEL: 'gpt-5' })).toThrow(/must be deepseek-flash/u);
    expect(() => loadThreadEstablishmentBrainConfig({ ...qualified, THREAD_ESTABLISHMENT_TIMEOUT_MS: '50' })).toThrow(/between 1000 and 20000/u);
    const config = loadThreadEstablishmentBrainConfig({ ...qualified, THREAD_ESTABLISHMENT_TIMEOUT_MS: '3000' });
    expect(config).toEqual({ ...CONFIG, apiKey: 'k', timeoutMs: 3_000 });
    expect(loadThreadEstablishmentBrainConfig(qualified).model).toBe('deepseek-flash');
  });
});

describe('output parsing is fail-closed (fixtures 40/41/46)', () => {
  // RE-ANCHORED (INTEL-RECOVERY-01 C1 / C2): a proposal also carries the understanding, null / [] when not given.
  it('accepts well-formed proposals exactly', () => {
    const none = { topicName: null, relatedTopics: [] };
    expect(parseThreadEstablishmentOutput(GOOD_OUTPUT, REQUEST)).toEqual({ ...JSON.parse(GOOD_OUTPUT), ...none });
    expect(parseThreadEstablishmentOutput(NO_OUTPUT, REQUEST)).toEqual({ ...JSON.parse(NO_OUTPUT), ...none });
    const understood = { ...JSON.parse(GOOD_OUTPUT), topicName: 'زعل أحمد في الفريق', relatedTopics: [{ topicRef: 'T1', relation: 'PART_OF' }] };
    expect(parseThreadEstablishmentOutput(JSON.stringify(understood), REQUEST)).toEqual(understood);
  });

  it('INTEL-RECOVERY-01: an unusable understanding never fails the decision - it is normalised later, never refused', () => {
    const odd = { ...JSON.parse(GOOD_OUTPUT), topicName: 42, relatedTopics: 'T1' };
    expect(parseThreadEstablishmentOutput(JSON.stringify(odd), REQUEST)).toMatchObject({ decision: 'ESTABLISH_THREAD', topicName: 42, relatedTopics: 'T1' });
  });

  it('rejects widened, narrowed, mistyped or non-JSON output without inventing anything', () => {
    const good = JSON.parse(GOOD_OUTPUT);
    const mutate = (fn: (value: any) => void): string => {
      const copy = JSON.parse(GOOD_OUTPUT);
      fn(copy);
      return JSON.stringify(copy);
    };
    for (const output of [
      'not json',
      '',
      '[]',
      JSON.stringify({ ...good, score: 0.9 }),
      JSON.stringify({ ...good, confidence: 0.9 }),
      JSON.stringify({ ...good, rationale: 'because' }),
      JSON.stringify({ ...good, threadId: 't-1' }),
      JSON.stringify({ ...good, homeAnchorId: 'h-1' }),
      JSON.stringify({ ...good, canonicalSpatialAddress: { x: 1, y: 2 } }),
      JSON.stringify({ ...good, liveFocus: F_AHMED }),
      JSON.stringify({ ...good, similarity: 0.8 }),
      mutate((v) => delete v.path),
      mutate((v) => { v.decision = 'MAYBE'; }),
      mutate((v) => { v.path = 'TE-04'; }),
      mutate((v) => { v.path = 1; }),
      mutate((v) => { v.evidenceCuIds = 'cu-2'; }),
      mutate((v) => { v.evidenceCuIds = [2]; }),
      mutate((v) => { v.evidenceCuIds = ['']; }),
      mutate((v) => { v.evidenceCuIds = ['cu-1', 'cu-2', 'cu-3']; }),
      mutate((v) => { v.explicitSelectionAnchor = { text: 'أحمد' }; }),
      mutate((v) => { v.explicitSelectionAnchor.start = 0; }),
      mutate((v) => { v.explicitSelectionAnchor.occurrence = 0; }),
      mutate((v) => { v.explicitSelectionAnchor.occurrence = 1.5; }),
      mutate((v) => { v.explicitSelectionAnchor.occurrence = codePointLength(REQUEST.currentCu.committedText) + 1; }),
      mutate((v) => { v.explicitSelectionAnchor.text = ''; }),
    ]) {
      expect(parseCode(output)).toBe('INVALID_STRUCTURED_OUTPUT');
    }
  });

  it('a malformed structured output fails the provider call closed', async () => {
    const provider = new BrainThreadEstablishmentProvider(CONFIG, clientReturning('{"decision":"ESTABLISH_THREAD"}').client);
    expect(await code(provider.propose(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
  });
});

describe('the structured brain completion is fail-closed', () => {
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01: the provider envelope (DeepSeek's choices / finish_reason, OpenAI's status / output_text)
  // is read by the provider's structured brain and asserted in ITS spec; the adapter sees one answer text or none.
  it('parses only one complete answer; an empty, blank or absent answer is invalid output', async () => {
    for (const response of [completion(''), completion('   '), completion(null), completion(undefined), {}]) {
      expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientResolving(response).client).propose(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    }
  });

  it('classifies the brain transport\'s own unavailability (DeepSeek insufficient_system_resource, an OpenAI failed response) as unavailable, never as an answer', async () => {
    expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(new BrainUnavailableError()).client).propose(REQUEST))).toBe('UNAVAILABLE');
  });

  it('classifies the SDK timeout, rate limiting and gateway failures', async () => {
    const sdkTimeout = Object.assign(new Error('timed out'), { name: 'APIConnectionTimeoutError' });
    expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(sdkTimeout).client).propose(REQUEST))).toBe('TIMEOUT');
    for (const status of [429, 502, 503, 504]) {
      const error = Object.assign(new Error('unavailable'), { status });
      expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(error).client).propose(REQUEST))).toBe('UNAVAILABLE');
    }
    const badRequest = Object.assign(new Error('bad request'), { status: 400 });
    expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(badRequest).client).propose(REQUEST))).toBe('PROVIDER_ERROR');
  });
});

describe('transport failure classification (fixture 45)', () => {
  it('classifies timeout, unavailability and everything else without inventing a proposal', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(abort).client).propose(REQUEST))).toBe('TIMEOUT');
    const unavailable = Object.assign(new Error('bad gateway'), { status: 503 });
    expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(unavailable).client).propose(REQUEST))).toBe('UNAVAILABLE');
    const connection = Object.assign(new Error('conn'), { name: 'APIConnectionError' });
    expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(connection).client).propose(REQUEST))).toBe('UNAVAILABLE');
    expect(await code(new BrainThreadEstablishmentProvider(CONFIG, clientThrowing(new Error('boom')).client).propose(REQUEST))).toBe('PROVIDER_ERROR');
  });

  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): a provider refusal for missing consent is its own outcome,
  // refused BEFORE any request (the real binding over a counting client); an unanswerable coverage read stays technical.
  it('ISR-01 G2 §3: a consent refusal is PROVIDER_NOT_COVERED with no request; an unanswerable coverage read stays PROVIDER_ERROR', async () => {
    const create = jest.fn();
    const run = (client: StructuredBrainClient) => new BrainThreadEstablishmentProvider(CONFIG, client).propose(REQUEST);
    const bound = (covered: () => Promise<boolean>): StructuredBrainClient => bindStructuredBrainToConsent({ complete: create }, 'DEEPSEEK', () => ({ covered }));
    const asPerson = (work: () => Promise<unknown>) => runWithAiUsageAttribution({ userId: '44444444-4444-4444-8444-444444444444' }, work);
    await expect(asPerson(() => run(bound(async () => false)))).rejects.toEqual(new ThreadEstablishmentProviderError('PROVIDER_NOT_COVERED'));
    await expect(asPerson(() => run(bound(async () => { throw new Error('coverage read failed'); })))).rejects.toEqual(new ThreadEstablishmentProviderError('PROVIDER_ERROR'));
    expect(create).not.toHaveBeenCalled();
  });
});
