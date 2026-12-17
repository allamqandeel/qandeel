import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { bindStructuredBrainToConsent } from '../model-router/cognitive-provider-binding';
import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import { BrainUnavailableError } from '../model-router/structured-brain-client';
import type { CurrentCuInput } from '../conversational-focus/conversational-focus.types';
import type { CanonicalCuFocusSemanticPayload } from '../conversational-focus/durable-focus-payload.types';
import { DEEPSEEK_FLASH_MODEL } from '../model-router/providers/deepseek/deepseek-client';
import { BrainThreadContinuityProvider } from './brain-thread-continuity.provider';
import { THREAD_CONTINUITY_PROMPT_VERSION, type ThreadContinuityBrainConfig } from './thread-continuity-provider.config';
import { THREAD_CONTINUITY_SCHEMA_VERSION, ThreadContinuityProviderError, type ThreadContinuityResolutionRequest } from './thread-continuity-provider.types';
import { THREAD_CONTINUITY_DECISIONS } from './thread-continuity.types';

// S8A-03 (D1): the Thread Continuity adapter's transport, request shape and failure classification on DeepSeek Flash.
// Its parsers and the deterministic validator are covered by `thread-continuity-evaluator.service.spec.ts`.

const CU = '11111111-2222-4333-8444-555555555555';
const PRIOR_CU = '11111111-2222-4333-8444-666666666666';
const HANDLE = '5ef8538d-ddda-5e11-b7d9-052be85de59a';
const TEXT = 'عايز أرجع لأحمد بتاع الشغل.';
const threadId = (n: number) => `${n.toString(16).padStart(8, '0')}-0000-5000-8000-000000000000`;

const CONFIG: ThreadContinuityBrainConfig = {
  provider: 'DEEPSEEK', reasoningEffort: 'none', model: DEEPSEEK_FLASH_MODEL, apiKey: 'test-key', timeoutMs: 8_000, maxOutputTokens: 1_024,
  maxRetries: 0, promptVersion: THREAD_CONTINUITY_PROMPT_VERSION, schemaVersion: 1,
};

const currentCu: CurrentCuInput = { cuId: CU, sourceTurnId: '77777777-7777-4777-8777-777777777777', sourceRole: 'USER', committedText: TEXT, ordinalWithinTurn: 0 };
const semantics: CanonicalCuFocusSemanticPayload = {
  unit_id: CU, functions: ['REQUEST'], sequence_position: 'INITIATING', target_cu_id: null, claim_attributions: [],
  references: [{ reference_index: 0, anchor_text: 'أحمد', anchor_occurrence: 1, span_start: 11, span_end: 15, state: 'RESOLVED', resolved_handle_id: HANDLE, creates_handle: true, candidate_handle_ids: [] }],
  attention: { kind: 'START_NEW_FOCUS', reason: 'DIRECT_SUBJECT', emerging_focus_id: '4ef8538d-ddda-5e11-b7d9-052be85de59a', creates_focus: true, grounding_reference_index: 0 },
};
const REQUEST: ThreadContinuityResolutionRequest = {
  schemaVersion: THREAD_CONTINUITY_SCHEMA_VERSION,
  currentCu,
  currentFocusSemantics: semantics,
  currentFocusGrounding: { emergingFocusId: '4ef8538d-ddda-5e11-b7d9-052be85de59a', groundingSurfaces: [{ cuId: CU, exactSurface: 'أحمد', committedCuText: TEXT }] },
  candidates: [1, 2].map((n) => ({
    threadId: threadId(n),
    identityEvidence: [{ sessionId: '88888888-8888-4888-8888-888888888888', cuId: PRIOR_CU, exactSurface: 'أحمد', committedCuText: 'أحمد نفسه بدأ يقلقني <tag>.', sourceRole: 'USER' as const }],
  })),
};
const SCREENING = JSON.stringify({ possibleSameThreadIds: [threadId(1)] });
const RESOLUTION = JSON.stringify({ decision: 'BIND_EXISTING', threadId: threadId(1), candidateThreadIds: [], currentEvidenceReferenceIndexes: [0], priorEvidenceRefs: [{ cuId: PRIOR_CU, exactSurface: 'أحمد' }] });

const completion = (content: string | null | undefined) => ({ content: content ?? undefined, usage: null });
const clientOf = (create: jest.Mock) => ({ complete: create });
const returning = (response: unknown) => { const create = jest.fn().mockResolvedValue(response); return { create, client: clientOf(create) }; };
const throwing = (error: unknown) => { const create = jest.fn().mockRejectedValue(error); return { create, client: clientOf(create) }; };
const systemOf = (create: jest.Mock): string => create.mock.calls[0][0].instructions;
const schemaIn = (create: jest.Mock): Record<string, any> => (create.mock.calls[0][0] as { schema: Record<string, any> }).schema;
const schemaOf = schemaIn;
const code = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ThreadContinuityProviderError) return error.code;
    throw error;
  }
  throw new Error('expected a provider rejection');
};

describe('BrainThreadContinuityProvider request shaping', () => {
  it('screens with one DeepSeek Flash JSON Output call: closed schema, untrusted-data envelope, no thinking, no SDK retries', async () => {
    const { create, client } = returning(completion(SCREENING));
    await expect(new BrainThreadContinuityProvider(CONFIG, client).screen(REQUEST)).resolves.toEqual({ possibleSameThreadIds: [threadId(1)] });
    expect(create).toHaveBeenCalledTimes(1);
    const [body, options] = create.mock.calls[0];
    expect(options).toEqual({ timeout: 8_000, maxRetries: 0, signal: expect.any(AbortSignal) });
    expect(Object.keys(body).sort()).toEqual(['data', 'instructions', 'maxTokens', 'schema']);
    expect(body).toMatchObject({ maxTokens: 1_024 });
    expect(schemaOf(create)).toEqual({
      type: 'object', additionalProperties: false, required: ['possibleSameThreadIds'],
      properties: { possibleSameThreadIds: { type: 'array', maxItems: 2, items: { type: 'string' } } },
    });
    const user = body.data as string;
    expect(user).toMatch(/^<thread_continuity_source>.*<\/thread_continuity_source>$/su);
    expect(user).toContain('\\u003ctag\\u003e');
    expect(user).not.toContain('<tag>');
    expect(JSON.stringify(body)).not.toContain('test-key');
  });

  it('resolves with the closed five-key resolution schema and accepts only its exact shape', async () => {
    const { create, client } = returning(completion(RESOLUTION));
    await expect(new BrainThreadContinuityProvider(CONFIG, client).resolve(REQUEST)).resolves.toEqual(JSON.parse(RESOLUTION));
    const schema = schemaOf(create);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(['decision', 'threadId', 'candidateThreadIds', 'currentEvidenceReferenceIndexes', 'priorEvidenceRefs']);
    expect(schema.properties.decision.enum).toEqual([...THREAD_CONTINUITY_DECISIONS]);
    expect(JSON.stringify(schema)).not.toMatch(/score|confidence|rationale|rank|home|spatial|relation/iu);
  });

  it('refuses to call the provider for a structurally invalid request', async () => {
    const { create, client } = returning(completion(SCREENING));
    const provider = new BrainThreadContinuityProvider(CONFIG, client);
    expect(await code(provider.screen({ ...REQUEST, schemaVersion: 2 as never }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.resolve({ ...REQUEST, currentCu: { ...currentCu, committedText: '' } }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await code(provider.resolve({ ...REQUEST, currentFocusSemantics: { ...semantics, unit_id: PRIOR_CU } }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(create).not.toHaveBeenCalled();
  });
});

describe('BrainThreadContinuityProvider completion envelope and failures', () => {
  it('parses only one complete answer; an empty, blank or absent answer is invalid output', async () => {
    for (const response of [completion(''), completion('   '), completion(null), completion(undefined), {}]) {
      expect(await code(new BrainThreadContinuityProvider(CONFIG, returning(response).client).screen(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
      expect(await code(new BrainThreadContinuityProvider(CONFIG, returning(response).client).resolve(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    }
  });

  it('classifies the brain transport\'s own unavailability, rate limiting and gateway failures as unavailable', async () => {
    expect(await code(new BrainThreadContinuityProvider(CONFIG, throwing(new BrainUnavailableError()).client).screen(REQUEST))).toBe('UNAVAILABLE');
    for (const error of [
      Object.assign(new Error('rate'), { status: 429 }),
      Object.assign(new Error('gateway'), { status: 502 }),
      Object.assign(new Error('busy'), { status: 503 }),
      Object.assign(new Error('socket'), { name: 'APIConnectionError' }),
    ]) {
      expect(await code(new BrainThreadContinuityProvider(CONFIG, throwing(error).client).resolve(REQUEST))).toBe('UNAVAILABLE');
    }
  });

  it('classifies timeouts and everything else without retrying or inventing a proposal', async () => {
    const timeout = throwing(Object.assign(new Error('timed out'), { name: 'APIConnectionTimeoutError' }));
    expect(await code(new BrainThreadContinuityProvider(CONFIG, timeout.client).screen(REQUEST))).toBe('TIMEOUT');
    expect(timeout.create).toHaveBeenCalledTimes(1);
    const hanging = jest.fn((_body, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }));
    expect(await code(new BrainThreadContinuityProvider({ ...CONFIG, timeoutMs: 10 }, clientOf(hanging)).resolve(REQUEST))).toBe('TIMEOUT');
    expect(hanging).toHaveBeenCalledTimes(1);
    const generic = throwing(Object.assign(new Error('bad request'), { status: 400 }));
    expect(await code(new BrainThreadContinuityProvider(CONFIG, generic.client).resolve(REQUEST))).toBe('PROVIDER_ERROR');
    expect(generic.create).toHaveBeenCalledTimes(1);
  });

  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): a provider refusal for missing consent is its own outcome,
  // refused BEFORE any request (the real binding over a counting client); an unanswerable coverage read stays technical.
  it('ISR-01 G2 §3: a consent refusal is PROVIDER_NOT_COVERED with no request; an unanswerable coverage read stays PROVIDER_ERROR', async () => {
    const create = jest.fn();
    const run = (client: StructuredBrainClient) => new BrainThreadContinuityProvider(CONFIG, client).resolve(REQUEST);
    const bound = (covered: () => Promise<boolean>): StructuredBrainClient => bindStructuredBrainToConsent({ complete: create }, 'DEEPSEEK', () => ({ covered }));
    const asPerson = (work: () => Promise<unknown>) => runWithAiUsageAttribution({ userId: '44444444-4444-4444-8444-444444444444' }, work);
    await expect(asPerson(() => run(bound(async () => false)))).rejects.toEqual(new ThreadContinuityProviderError('PROVIDER_NOT_COVERED'));
    await expect(asPerson(() => run(bound(async () => { throw new Error('coverage read failed'); })))).rejects.toEqual(new ThreadContinuityProviderError('PROVIDER_ERROR'));
    expect(create).not.toHaveBeenCalled();
  });
});
