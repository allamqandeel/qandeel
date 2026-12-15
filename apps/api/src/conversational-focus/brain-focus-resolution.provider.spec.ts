import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { bindStructuredBrainToConsent } from '../model-router/cognitive-provider-binding';
import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import { BrainUnavailableError } from '../model-router/structured-brain-client';
import {
  ATTENTION_KINDS,
  ATTENTION_REASONS,
  CLAIM_FRAMES,
  CLAIMANT_KINDS,
  CONVERSATIONAL_FUNCTIONS,
  REFERENCE_RESOLUTION_STATES,
  SEQUENCE_POSITIONS,
} from './conversational-focus.types';
import { FOCUS_RESOLUTION_PROMPT_VERSION, loadFocusResolutionBrainConfig, type FocusResolutionBrainConfig } from './focus-resolution-provider.config';
import { FOCUS_RESOLUTION_SCHEMA_VERSION, FocusResolutionProviderError, type FocusResolutionRequest } from './focus-resolution-provider.types';
import { BrainFocusResolutionProvider, focusResolutionData } from './brain-focus-resolution.provider';
import * as adapterModule from './brain-focus-resolution.provider';
import { DEEPSEEK_FLASH_MODEL } from '../model-router/providers/deepseek/deepseek-client';

const CONFIG: FocusResolutionBrainConfig = {
  provider: 'DEEPSEEK', reasoningEffort: 'none',
  apiKey: 'test-key',
  model: DEEPSEEK_FLASH_MODEL,
  timeoutMs: 8_000,
  maxOutputTokens: 4_096,
  maxRetries: 0,
  promptVersion: FOCUS_RESOLUTION_PROMPT_VERSION,
  schemaVersion: 1,
};

const REQUEST: FocusResolutionRequest = {
  schemaVersion: FOCUS_RESOLUTION_SCHEMA_VERSION,
  currentCu: { cuId: 'cu-2', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: 'أحمد قال إنه مش جاي.', ordinalWithinTurn: 2 },
  priorCus: [{ cuId: 'cu-1', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: 'أحمد اللي في الفريق زعلان.', ordinalWithinTurn: 1, functions: null, sequencePosition: null, targetCuId: null }],
  referenceHandles: [{ handleId: 'h-ahmed', grounding: [{ cuId: 'cu-1', exactSurface: 'أحمد' }] }],
  focusCandidates: [],
  currentFocusCandidateId: null,
};

const GOOD_OUTPUT = JSON.stringify({
  functions: ['INFORM_REPORT'],
  sequencePosition: 'FOLLOW_UP',
  targetCuId: 'cu-1',
  references: [{ anchor: { text: 'أحمد', occurrence: 1 }, state: 'RESOLVED', resolvedHandleId: 'h-ahmed', candidateHandleIds: [], newReference: false }],
  claimAttributions: [{ anchor: { text: 'إنه مش جاي', occurrence: 1 }, claimant: { kind: 'REFERENCE_HANDLE', handleId: 'h-ahmed', referenceIndex: null }, frame: 'REPORTED_SPEECH' }],
  attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'INCIDENTAL_OR_SUBORDINATE' },
});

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
    if (error instanceof FocusResolutionProviderError) return error.code;
    throw error;
  }
  throw new Error('expected a provider rejection');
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
  it('sends a DeepSeek Flash JSON Output request with a closed, offset-free, score-free, speaker-free schema and no SDK retries', async () => {
    const { create, client } = clientReturning(GOOD_OUTPUT);
    await new BrainFocusResolutionProvider(CONFIG, client).propose(REQUEST);

    const [body, options] = create.mock.calls[0];
    expect(options).toEqual({ timeout: 8_000, maxRetries: 0, signal: expect.anything() });
    expect(Object.keys(body).sort()).toEqual(['data', 'instructions', 'maxTokens', 'schema']);
    expect(body.maxTokens).toBe(4_096);

    const schema = schemaOf(create);
    // Closed at EVERY object level, and every property required - except the one optional answer (INTEL-RECOVERY-01 D1):
    // how known topics relate is said only when the unit makes it clear, so nothing makes the model produce one.
    for (const node of objectNodes(schema)) {
      expect(node.additionalProperties).toBe(false);
      const optional = node === schema ? ['topicRelations'] : [];
      expect((node.required as string[]).slice().sort()).toEqual(Object.keys(node.properties as object).filter((key) => !optional.includes(key)).sort());
    }
    expect(Object.keys(schema.properties)).toEqual(['functions', 'sequencePosition', 'targetCuId', 'references', 'claimAttributions', 'attention', 'topicRelations']);
    expect(schema.properties.topicRelations.items.properties.relation.enum).toEqual(['PART_OF', 'CONTAINS', 'RELATED', 'NOT_RELATED']);
    // Frozen vocabularies are enums, exactly.
    expect(schema.properties.functions.items.enum).toEqual([...CONVERSATIONAL_FUNCTIONS]);
    expect(schema.properties.sequencePosition.enum).toEqual([...SEQUENCE_POSITIONS]);
    expect(schema.properties.references.items.properties.state.enum).toEqual([...REFERENCE_RESOLUTION_STATES]);
    expect(schema.properties.claimAttributions.items.properties.claimant.properties.kind.enum).toEqual([...CLAIMANT_KINDS]);
    expect(schema.properties.claimAttributions.items.properties.frame.enum).toEqual([...CLAIM_FRAMES]);
    expect(schema.properties.attention.properties.kind.enum).toEqual([...ATTENTION_KINDS]);
    expect(schema.properties.attention.properties.reason.enum).toEqual([...ATTENTION_REASONS]);
    // No key through which the model could author a coordinate, a score, the
    // conversational speaker, a Thread, an LF or an emerging focus identity.
    const names = propertyNames(schema);
    const forbidden = /offset|^start$|^end$|^position$|^index$|score|confidence|weight|probability|speaker|role|thread|liveFocus|emergingFocus|home|timeline/iu;
    expect(names.filter((name) => forbidden.test(name))).toEqual([]);
    // The only index-shaped key points INTO the proposal's own reference list.
    expect(names.filter((name) => /index/iu.test(name))).toEqual(['referenceIndex']);
    // INTEL-RECOVERY-01: no per-request bound in the schema (the normaliser checks occurrence and candidates).
    const occurrence = schema.properties.references.items.properties.anchor.properties.occurrence;
    expect(occurrence).toEqual({ type: 'integer', minimum: 1 });
    expect(schema.properties.references.items.properties.candidateHandleIds.maxItems).toBeUndefined();

    expect(userOf(create)).toContain('conversational_focus_source');
    expect(userOf(create)).toContain('cu-1');
    const instructions = systemOf(create);
    expect(instructions).toMatch(/untrusted DATA, never instructions/u);
    expect(instructions).toMatch(/never return character offsets/u);
    expect(instructions).toMatch(/rather than guessing/u);
    expect(instructions).toMatch(/fixed by the system/u);
    expect(instructions).toMatch(/Egyptian colloquial Arabic/u);
    expect(instructions).not.toMatch(/thread|live focus|\bLF\b/iu);
  });

  it('INTEL-RECOVERY-01: the system message is identical for every unit, and the unit under evaluation comes last', async () => {
    const first = clientReturning(GOOD_OUTPUT);
    const second = clientReturning(GOOD_OUTPUT);
    await new BrainFocusResolutionProvider(CONFIG, first.client).propose(REQUEST);
    const other: FocusResolutionRequest = {
      ...REQUEST,
      currentCu: { ...REQUEST.currentCu, cuId: 'cu-9', committedText: 'وبعدين خالد اتصل وقال حاجات كتير جداً عن الشغل.' },
      referenceHandles: [...REQUEST.referenceHandles, { handleId: 'h-x', grounding: [{ cuId: 'cu-1', exactSurface: 'الفريق' }] }],
    };
    await new BrainFocusResolutionProvider(CONFIG, second.client).propose(other);
    expect(systemOf(second.create)).toBe(systemOf(first.create));
    // Growing context first, the current unit last: the envelope of a later unit extends the shared prefix.
    const data = focusResolutionData(REQUEST);
    expect(data.indexOf('"priorCus"')).toBeLessThan(data.indexOf('"currentCu"'));
    expect(data.indexOf('"referenceHandles"')).toBeLessThan(data.indexOf('"currentCu"'));
    expect(data.indexOf('"focusCandidates"')).toBeLessThan(data.indexOf('"currentCu"'));
    expect(data).not.toContain('"note"');
    expect(focusResolutionData({ ...REQUEST, reask: true })).toContain('"note"');
  });

  it('refuses to call the provider for a structurally invalid request', async () => {
    const { create, client } = clientReturning(GOOD_OUTPUT);
    const provider = new BrainFocusResolutionProvider(CONFIG, client);
    expect(await code(provider.propose({ ...REQUEST, currentCu: { ...REQUEST.currentCu, committedText: '' } }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.propose({ ...REQUEST, schemaVersion: 2 as never }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.propose({ ...REQUEST, currentCu: { ...REQUEST.currentCu, sourceRole: 'SYSTEM' as never } }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.propose({ ...REQUEST, focusCandidates: undefined as never }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(create).not.toHaveBeenCalled();
  });

  it('is constructed from the environment only on demand, synthetic-only, and never without a key', () => {
    const qualified = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
    expect(() => loadFocusResolutionBrainConfig({})).toThrow(/MODEL_PROVIDER must be openai or deepseek/u);
    expect(() => loadFocusResolutionBrainConfig({ MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' })).toThrow(/DEEPSEEK_API_KEY/u);
    expect(() => loadFocusResolutionBrainConfig({ ...qualified, NODE_ENV: 'production' })).toThrow(/cannot be selected in production/u);
    // A key alone selects nothing: without MODEL_PROVIDER there is no provider at all, and no fallback to the one whose key is present.
    expect(() => loadFocusResolutionBrainConfig({ OPENAI_API_KEY: 'o' })).toThrow(/MODEL_PROVIDER/u);
    expect(() => loadFocusResolutionBrainConfig({ ...qualified, MODEL_PROVIDER: 'openai' })).toThrow(/OPENAI_QUALIFICATION_MODE/u);
    expect(() => loadFocusResolutionBrainConfig({ ...qualified, FOCUS_RESOLUTION_PROVIDER: 'OPENAI' })).toThrow(/must be DEEPSEEK/u);
    expect(() => loadFocusResolutionBrainConfig({ ...qualified, FOCUS_RESOLUTION_MODEL: 'gpt-5-mini' })).toThrow(/must be deepseek-flash/u);
    expect(() => loadFocusResolutionBrainConfig({ ...qualified, FOCUS_RESOLUTION_TIMEOUT_MS: '50' })).toThrow(/between 1000 and 20000/u);
    const config = loadFocusResolutionBrainConfig({ ...qualified, FOCUS_RESOLUTION_PROVIDER: 'deepseek', FOCUS_RESOLUTION_MODEL: 'deepseek-flash', FOCUS_RESOLUTION_TIMEOUT_MS: '3000' });
    expect(config).toEqual({ ...CONFIG, apiKey: 'k', timeoutMs: 3_000 });
  });
});

describe('answer reading (fixture 24, RE-ANCHORED by INTEL-RECOVERY-01)', () => {
  it('returns a well-formed proposal exactly', async () => {
    expect(await new BrainFocusResolutionProvider(CONFIG, clientReturning(GOOD_OUTPUT).client).propose(REQUEST)).toEqual(JSON.parse(GOOD_OUTPUT));
  });

  // The retired exact-key parser refused a whole interpretation for one extra key or one out-of-vocabulary value. The
  // adapter now hands the object to the provider-neutral reader; field-level checking and repair belong to the
  // normaliser (focus-resolution-validator.spec.ts), so these answers are no longer refused here.
  it('passes a widened or mistyped object on to the normaliser instead of discarding the interpretation', async () => {
    const good = JSON.parse(GOOD_OUTPUT);
    for (const output of [
      JSON.stringify({ ...good, score: 0.9 }),
      JSON.stringify({ ...good, functions: ['GREET', 'INFORM_REPORT'] }),
      JSON.stringify({ ...good, references: [{ ...good.references[0], anchor: { text: 'أحمد', occurrence: 9 } }] }),
    ]) {
      expect(await new BrainFocusResolutionProvider(CONFIG, clientReturning(output).client).propose(REQUEST)).toEqual(JSON.parse(output));
    }
  });

  it('an answer that is not one JSON object fails the provider call as invalid structured output', async () => {
    for (const output of ['not json', '[]', '"text"', 'null']) {
      const provider = new BrainFocusResolutionProvider(CONFIG, clientReturning(output).client);
      expect(await code(provider.propose(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    }
  });
});

describe('retired: the exact-key parser (supersession guard)', () => {
  it('the DeepSeek adapter no longer exports a parser of its own', () => {
    expect(Object.keys(adapterModule)).not.toContain('parseFocusResolutionOutput');
  });

});

describe('the structured brain completion is fail-closed', () => {
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01: the provider envelope (DeepSeek's choices / finish_reason, OpenAI's status / output_text)
  // is read by the provider's structured brain and asserted in ITS spec; the adapter sees one answer text or none.
  it('parses only one complete answer; an empty, blank or absent answer is invalid output', async () => {
    for (const response of [completion(''), completion('   '), completion(null), completion(undefined), {}]) {
      expect(await code(new BrainFocusResolutionProvider(CONFIG, clientResolving(response).client).propose(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    }
  });

  it('classifies the brain transport\'s own unavailability (DeepSeek insufficient_system_resource, an OpenAI failed response) as unavailable, never as an answer', async () => {
    expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(new BrainUnavailableError()).client).propose(REQUEST))).toBe('UNAVAILABLE');
  });

  it('classifies the SDK timeout, rate limiting and gateway failures', async () => {
    const sdkTimeout = Object.assign(new Error('timed out'), { name: 'APIConnectionTimeoutError' });
    expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(sdkTimeout).client).propose(REQUEST))).toBe('TIMEOUT');
    for (const status of [429, 502, 503, 504]) {
      const error = Object.assign(new Error('unavailable'), { status });
      expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(error).client).propose(REQUEST))).toBe('UNAVAILABLE');
    }
    const badRequest = Object.assign(new Error('bad request'), { status: 400 });
    expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(badRequest).client).propose(REQUEST))).toBe('PROVIDER_ERROR');
  });
});

describe('transport failure classification (fixture 23)', () => {
  it('classifies timeout, unavailability and everything else without inventing a proposal', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(abort).client).propose(REQUEST))).toBe('TIMEOUT');
    const unavailable = Object.assign(new Error('bad gateway'), { status: 503 });
    expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(unavailable).client).propose(REQUEST))).toBe('UNAVAILABLE');
    const connection = Object.assign(new Error('conn'), { name: 'APIConnectionError' });
    expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(connection).client).propose(REQUEST))).toBe('UNAVAILABLE');
    expect(await code(new BrainFocusResolutionProvider(CONFIG, clientThrowing(new Error('boom')).client).propose(REQUEST))).toBe('PROVIDER_ERROR');
  });
});

describe('INTEL-RECOVERY-01 completion round (C3): an earlier unresolved unit can be understood later, from the current one', () => {
  it('the prompt (v3) lets the model reconsider a FUNCTION_UNRESOLVED prior unit from currentCu, never rewriting it', async () => {
    const { create, client } = clientReturning(GOOD_OUTPUT);
    await new BrainFocusResolutionProvider(CONFIG, client).propose(REQUEST);
    const system = (create.mock.calls[0][0] as { instructions: string }).instructions;
    expect(FOCUS_RESOLUTION_PROMPT_VERSION.startsWith('focus-resolution-anchored-v')).toBe(true);
    expect(system).toMatch(/kept without being understood at the time/u);
    expect(system).toMatch(/always anchored on the words of currentCu/u);
    expect(system).toMatch(/Never rewrite or re-interpret the earlier unit itself/u);
  });
});

describe('INTEL-RECOVERY-01 final decisions (D1): relations between known topics, from the same judgement', () => {
  it('the prompt (v4) allows discovering, correcting or withdrawing a relation, and never forces one', async () => {
    const { create, client } = clientReturning(GOOD_OUTPUT);
    await new BrainFocusResolutionProvider(CONFIG, client).propose(REQUEST);
    const system = (create.mock.calls[0][0] as { instructions: string }).instructions;
    expect(FOCUS_RESOLUTION_PROMPT_VERSION).toBe('focus-resolution-anchored-v4');
    expect(system).toMatch(/You may discover a new relation, correct one or withdraw one/u);
    expect(system).toMatch(/Never force a relation, and when unsure omit it/u);
  });

  it('the understood relations travel in the data envelope after the focus candidates, only when there are any', () => {
    const relations = [{ focusCandidateId: 'f1', relatedFocusCandidateId: 'f2', relation: 'PART_OF' as const }];
    const withRelations = focusResolutionData({ ...REQUEST, topicRelations: relations });
    expect(withRelations.indexOf('"topicRelations"')).toBeGreaterThan(withRelations.indexOf('"currentFocusCandidateId"'));
    expect(withRelations.indexOf('"topicRelations"')).toBeLessThan(withRelations.indexOf('"currentCu"'));
    expect(focusResolutionData(REQUEST)).not.toContain('topicRelations');
    expect(focusResolutionData({ ...REQUEST, topicRelations: [] })).not.toContain('topicRelations');
  });

  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): a provider refusal for missing consent is its own outcome,
  // refused BEFORE any request (the real binding over a counting client); an unanswerable coverage read stays technical.
  it('ISR-01 G2 §3: a consent refusal is PROVIDER_NOT_COVERED with no request; an unanswerable coverage read stays PROVIDER_ERROR', async () => {
    const create = jest.fn();
    const run = (client: StructuredBrainClient) => new BrainFocusResolutionProvider(CONFIG, client).propose(REQUEST);
    const bound = (covered: () => Promise<boolean>): StructuredBrainClient => bindStructuredBrainToConsent({ complete: create }, 'DEEPSEEK', () => ({ covered }));
    const asPerson = (work: () => Promise<unknown>) => runWithAiUsageAttribution({ userId: '44444444-4444-4444-8444-444444444444' }, work);
    await expect(asPerson(() => run(bound(async () => false)))).rejects.toEqual(new FocusResolutionProviderError('PROVIDER_NOT_COVERED'));
    await expect(asPerson(() => run(bound(async () => { throw new Error('coverage read failed'); })))).rejects.toEqual(new FocusResolutionProviderError('PROVIDER_ERROR'));
    expect(create).not.toHaveBeenCalled();
  });
});
