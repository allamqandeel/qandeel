// ISR-01 ARC 1 G2 Final Acceptance Directions, item AI-01 (2026-12-15; migration 0265): the Shared World and Public World
// provider paths are bound to their own disclosure, refused BEFORE any data is sent. The real structured-brain factory, the
// real accounted transports and the real SDK clients; the network is a recording fake transport (globalThis.fetch): no
// request leaves the process and no provider is ever called. The coverage fakes answer as 0265's
// server_provider_disclosure_covered_v1 does (verify-migration-0265.mjs proves the database's answers on PostgreSQL).
import { AiProviderCallAccounting, type AiProviderCallBeginRecord } from '../ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution, type AiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { BRAIN_ROLES, type BrainProvider, type BrainRole, type BrainRoleConfig } from './brain-provider';
import { PROVIDER_NOT_COVERED, type CognitiveProviderCoverage } from './cognitive-provider-binding';
import type { ModelRouter, ModelRouterRequest } from './model-router.types';
import {
  bindModelRouterToDisclosure, isProviderDisclosureNotCovered, PROVIDER_DISCLOSURE_UNAVAILABLE, ProviderDisclosureRefusedError,
  replyDisclosureGate, supabaseProviderDisclosureCoverage, type ProviderDisclosureCoverage,
} from './provider-disclosure-binding';
import { DEEPSEEK_FLASH_MODEL } from './providers/deepseek/deepseek-client';
import { OPENAI_LUNA_MODEL } from './providers/openai/openai-client';
import { createStructuredBrain } from './structured-brain.factory';

const AGREED = '11111111-1111-4111-8111-111111111111';
const NEVER = '22222222-2222-4222-8222-222222222222';
const WORLD = '33333333-3333-4333-8333-333333333333';
const MATERIAL = '44444444-4444-4444-8444-444444444444';

type Asked = Array<[string, string, BrainProvider, string | undefined]>;
/** 0265's answer: AGREED agreed to a current text naming DeepSeek only; NEVER agreed to nothing. */
function disclosureOf(asked: Asked = []): ProviderDisclosureCoverage {
  return { covered: async (userId, service, provider, worldId) => { asked.push([userId, service, provider, worldId]); return userId === AGREED && provider === 'DEEPSEEK'; } };
}
/** The cognitive-analysis consent: never asked by these paths (independence). */
const COGNITIVE_NEVER_ASKED: CognitiveProviderCoverage = { covered: async () => { throw new Error('the analysis consent must not be asked'); } };

const OPENAI_ANSWER = {
  id: 'resp_fake', object: 'response', created_at: 0, status: 'completed', model: OPENAI_LUNA_MODEL,
  output: [{ type: 'message', id: 'msg_fake', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text: '{"ok":true}', annotations: [] }] }],
  usage: { input_tokens: 10, input_tokens_details: { cached_tokens: 0 }, output_tokens: 3, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 13 },
};
const DEEPSEEK_ANSWER = {
  id: 'chat_fake', object: 'chat.completion', created: 0, model: DEEPSEEK_FLASH_MODEL,
  choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '{"ok":true}' } }],
  usage: { prompt_tokens: 9, prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: 9, completion_tokens: 2, total_tokens: 11 },
};
let outbound: string[] = [];
const realFetch = globalThis.fetch;
beforeEach(() => {
  outbound = [];
  globalThis.fetch = jest.fn(async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    outbound.push(url);
    return new Response(JSON.stringify(url.includes('deepseek') ? DEEPSEEK_ANSWER : OPENAI_ANSWER), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});
afterAll(() => { globalThis.fetch = realFetch; });

const config = (provider: BrainProvider): BrainRoleConfig => ({
  provider, apiKey: 'test-only', model: provider === 'OPENAI' ? OPENAI_LUNA_MODEL : DEEPSEEK_FLASH_MODEL,
  reasoningEffort: provider === 'OPENAI' ? 'low' : 'none', timeoutMs: 5_000, maxOutputTokens: 64, maxRetries: 0,
});
const REQUEST = { instructions: 'synthetic', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false }, data: '<x>synthetic</x>', maxTokens: 64 };
function call(role: BrainRole, provider: BrainProvider, attribution: AiUsageAttribution | null, disclosure: ProviderDisclosureCoverage) {
  const begun: AiProviderCallBeginRecord[] = [];
  const accounting = new AiProviderCallAccounting({ begin: async (r) => { begun.push(r); }, settle: async () => undefined });
  const client = createStructuredBrain(role, config(provider), 'SHARED_SEMANTIC_READING', accounting, COGNITIVE_NEVER_ASKED, disclosure);
  const work = () => client.complete(REQUEST, { timeout: 5_000, maxRetries: 0, signal: new AbortController().signal });
  return { begun, result: attribution === null ? work() : runWithAiUsageAttribution(attribution, work) };
}
const shared = (userId: string): AiUsageAttribution => ({ userId, sourceWorldId: WORLD, sourceSharedMaterialId: MATERIAL });

const WORLD_ROLES = (Object.keys(BRAIN_ROLES) as BrainRole[]).filter((role) => BRAIN_ROLES[role].consent !== 'COGNITIVE_ANALYSIS');

describe('ISR-01 AI-01: the Shared and Public roles are bound to their own disclosure', () => {
  it('every Shared / Public role (and R3 WP4-A: the agreement to a forgetting, under the reply\'s own) is bound to ITS service: not agreed - refused, PROVIDER_NOT_COVERED, no ledger row, no request', async () => {
    expect(WORLD_ROLES).toHaveLength(6);
    for (const role of WORLD_ROLES) {
      const service = BRAIN_ROLES[role].consent;
      const asked: Asked = [];
      const { begun, result } = call(role, 'DEEPSEEK', service === 'SHARED_WORLD' ? shared(NEVER) : { userId: NEVER }, disclosureOf(asked));
      const error = await result.catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ProviderDisclosureRefusedError);
      expect(error).toMatchObject({ code: PROVIDER_NOT_COVERED, service, refusal: 'NOT_COVERED' });
      expect(isProviderDisclosureNotCovered(error)).toBe(true);
      expect(begun).toEqual([]);
      expect(asked).toEqual([[NEVER, service, 'DEEPSEEK', service === 'SHARED_WORLD' ? WORLD : undefined]]);
    }
    expect(outbound).toEqual([]);
  });

  it('agreed to a text naming the provider: sent, through the accounted transport, without asking the analysis consent', async () => {
    const asked: Asked = [];
    const { begun, result } = call('SHARED_DISCLOSURE_JUDGE', 'DEEPSEEK', shared(AGREED), disclosureOf(asked));
    await expect(result).resolves.toEqual(expect.objectContaining({ content: '{"ok":true}' }));
    expect(begun).toHaveLength(1);
    expect(outbound).toHaveLength(1);
    await expect(call('PUBLIC_SEMANTIC_INTERPRETATION', 'DEEPSEEK', { userId: AGREED }, disclosureOf()).result).resolves.toBeDefined();
  });

  it('a provider the agreed text does not name is refused before sending', async () => {
    await expect(call('PUBLIC_SEMANTIC_INTERPRETATION', 'OPENAI', { userId: AGREED }, disclosureOf()).result).rejects.toMatchObject({ code: PROVIDER_NOT_COVERED });
    expect(outbound).toEqual([]);
  });

  it('fail-closed, classified as TECHNICAL (never a consent refusal): no attributed person, or no answer', async () => {
    const down: ProviderDisclosureCoverage = { covered: async () => { throw new Error('down'); } };
    for (const [attribution, coverage, refusal] of [[null, disclosureOf(), 'UNATTRIBUTED'], [shared(AGREED), down, 'COVERAGE_UNAVAILABLE']] as const) {
      const error = await call('SHARED_SEMANTIC_READING', 'DEEPSEEK', attribution, coverage).result.catch((caught: unknown) => caught);
      expect(error).toMatchObject({ code: PROVIDER_DISCLOSURE_UNAVAILABLE, refusal });
      expect(isProviderDisclosureNotCovered(error)).toBe(false);
    }
    expect(outbound).toEqual([]);
  });
});

describe('ISR-01 AI-01: the Shared and Public reply routers ask their disclosure before every generation', () => {
  const routerOf = () => {
    const sent: ModelRouterRequest[] = [];
    const inner: ModelRouter = {
      generate: jest.fn(async (request: ModelRouterRequest) => { sent.push(request); return { content: 'x', routingMetadata: { path: 'FAST' as const }, usage: { inputTokens: 1, outputTokens: 1 } }; }),
      stream: jest.fn(async () => { throw new Error('not under test'); }),
    };
    return { inner, sent };
  };
  const request = {} as ModelRouterRequest;

  it('not agreed: generate and stream are refused before the router is reached; agreed: sent', async () => {
    const { inner, sent } = routerOf();
    const asked: Asked = [];
    const bound = bindModelRouterToDisclosure(inner, 'SHARED_WORLD', () => disclosureOf(asked), { MODEL_PROVIDER: 'deepseek' });
    await expect(runWithAiUsageAttribution(shared(NEVER), () => bound.generate(request))).rejects.toMatchObject({ code: PROVIDER_NOT_COVERED });
    await expect(runWithAiUsageAttribution(shared(NEVER), () => bound.stream!(request, {} as never))).rejects.toMatchObject({ code: PROVIDER_NOT_COVERED });
    expect(sent).toEqual([]);
    expect(inner.stream).not.toHaveBeenCalled();
    await runWithAiUsageAttribution(shared(AGREED), () => bound.generate(request));
    expect(sent).toHaveLength(1);
    expect(asked.map(([user, service, provider, world]) => [user, service, provider, world])).toEqual([
      [NEVER, 'SHARED_WORLD', 'DEEPSEEK', WORLD], [NEVER, 'SHARED_WORLD', 'DEEPSEEK', WORLD], [AGREED, 'SHARED_WORLD', 'DEEPSEEK', WORLD]]);
  });

  it('the Public reply asks for the invoking person only (no World); a router without stream keeps none', async () => {
    const asked: Asked = [];
    const inner: ModelRouter = { generate: jest.fn(async () => ({ content: 'x', routingMetadata: { path: 'FAST' as const }, usage: { inputTokens: 1, outputTokens: 1 } })) };
    const bound = bindModelRouterToDisclosure(inner, 'PUBLIC_WORLD', () => disclosureOf(asked), { MODEL_PROVIDER: 'openai' });
    expect(bound.stream).toBeUndefined();
    await expect(runWithAiUsageAttribution({ userId: AGREED }, () => bound.generate(request))).rejects.toMatchObject({ code: PROVIDER_NOT_COVERED });
    expect(inner.generate).not.toHaveBeenCalled();
    expect(asked).toEqual([[AGREED, 'PUBLIC_WORLD', 'OPENAI', undefined]]);
  });

  it('no provider selected: nothing is asked and the router refuses on its own, exactly as before', async () => {
    const { inner } = routerOf();
    const asked: Asked = [];
    await bindModelRouterToDisclosure(inner, 'PUBLIC_WORLD', () => disclosureOf(asked), {}).generate(request);
    expect(asked).toEqual([]);
    expect(inner.generate).toHaveBeenCalledTimes(1);
  });

  it('NEGATIVE CONTROL: the same unbound router sends the not-agreed person\'s request', async () => {
    const { inner, sent } = routerOf();
    await runWithAiUsageAttribution(shared(NEVER), () => inner.generate(request));
    expect(sent).toHaveLength(1);
  });
});

describe('ISR-01 AI-01: the database read and the turn\'s reply gate', () => {
  it('asks 0265 with the World for SHARED_WORLD only; anything but a boolean is no answer', async () => {
    const rpc = jest.fn(async (_name: string, _body: Record<string, unknown>): Promise<unknown> => true);
    const coverage = supabaseProviderDisclosureCoverage({ rpc } as never);
    await coverage.covered(AGREED, 'SHARED_WORLD', 'DEEPSEEK', WORLD);
    await coverage.covered(AGREED, 'PUBLIC_WORLD', 'DEEPSEEK', WORLD);
    expect(rpc.mock.calls).toEqual([
      ['server_provider_disclosure_covered_v1', { p_user_id: AGREED, p_service: 'SHARED_WORLD', p_provider: 'DEEPSEEK', p_world_id: WORLD }],
      ['server_provider_disclosure_covered_v1', { p_user_id: AGREED, p_service: 'PUBLIC_WORLD', p_provider: 'DEEPSEEK', p_world_id: null }]]);
    rpc.mockResolvedValueOnce('true');
    await expect(coverage.covered(AGREED, 'REPLY', 'DEEPSEEK')).rejects.toThrow('PROVIDER_DISCLOSURE_COVERAGE_INTEGRITY');
  });

  it('the reply gate: ONE read launched at once; now() is PENDING until it settles, then its answer, without waiting', async () => {
    let answer: (value: boolean) => void = () => undefined;
    const covered = jest.fn(() => new Promise<boolean>((resolve) => { answer = resolve; }));
    const gate = replyDisclosureGate(AGREED, { covered }, { MODEL_PROVIDER: 'deepseek' });
    expect(covered).toHaveBeenCalledWith(AGREED, 'REPLY', 'DEEPSEEK', undefined);
    expect(gate.now()).toBe('PENDING');
    answer(false);
    await expect(gate.answer).resolves.toBe('NOT_COVERED');
    expect(gate.now()).toBe('NOT_COVERED');
    await expect(gate.require()).rejects.toMatchObject({ code: PROVIDER_NOT_COVERED });
    expect(covered).toHaveBeenCalledTimes(1);
    const yes = replyDisclosureGate(AGREED, { covered: async () => true }, { MODEL_PROVIDER: 'deepseek' });
    await expect(yes.require()).resolves.toBeUndefined();
    const none = replyDisclosureGate(AGREED, { covered }, {});
    await expect(none.answer).resolves.toBe('COVERED'); // no provider selected: nothing can be sent, nothing is asked
    expect(covered).toHaveBeenCalledTimes(1);
  });
});
