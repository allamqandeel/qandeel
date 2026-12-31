// ISR-01 ARC 1 Final Corrective Round, B-3 / DEC-18 (2026-12-15): cognitive analysis is bound to the provider the person's
// consent in force names, refused BEFORE any data is sent. The real structured-brain factory, the real accounted transports
// and the real OpenAI SDK clients; the network is a recording fake transport (globalThis.fetch): no request leaves the
// process and no provider is ever called. The coverage fake answers as 0257's server_cognitive_provider_covered_v1 does for
// the people below (verify-migration-0257.mjs proves the database's answers on real PostgreSQL).
import { AiProviderCallAccounting, type AiProviderCallBeginRecord } from '../ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { BRAIN_ROLES, type BrainProvider, type BrainRole, type BrainRoleConfig } from './brain-provider';
import {
  bindReadingEmbedderToConsent, CognitiveProviderNotCoveredError, supabaseCognitiveProviderCoverage, type CognitiveProviderCoverage,
} from './cognitive-provider-binding';
import type { ReadingEmbedder } from './embeddings/reading-embedder';
import { DEEPSEEK_FLASH_MODEL } from './providers/deepseek/deepseek-client';
import { OPENAI_LUNA_MODEL } from './providers/openai/openai-client';
import type { ProviderDisclosureCoverage } from './provider-disclosure-binding';
import { createStructuredBrain } from './structured-brain.factory';

const GRANTED = '11111111-1111-4111-8111-111111111111';      // GRANTED under COGNITIVE_ANALYSIS_V1 (providers {OPENAI})
const NEVER = '22222222-2222-4222-8222-222222222222';        // NOT_GRANTED after installation: no consent in force
const FUTURE = '33333333-3333-4333-8333-333333333333';       // GRANTED under a hypothetical version naming DEEPSEEK

/** 0257's answer for the three people above: the providers of the consent in force. */
const IN_FORCE: Record<string, readonly BrainProvider[]> = { [GRANTED]: ['OPENAI'], [NEVER]: [], [FUTURE]: ['DEEPSEEK'] };
function coverageOf(asked: Array<[string, BrainProvider]> = []): CognitiveProviderCoverage {
  return { covered: async (userId, provider) => { asked.push([userId, provider]); return (IN_FORCE[userId] ?? []).includes(provider); } };
}

// (The frozen Thread-evaluator contract keeps the role's name out of every file but the role table: the analysis roles are
// read from the table and pinned by their complement and their count.)
const ANALYSIS_ROLES = (Object.keys(BRAIN_ROLES) as BrainRole[]).filter((role) => BRAIN_ROLES[role].consent === 'COGNITIVE_ANALYSIS');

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

/** The recording fake transport: every outbound request is recorded; nothing leaves the process. */
let outbound: string[] = [];
const realFetch = globalThis.fetch;
beforeEach(() => {
  outbound = [];
  globalThis.fetch = jest.fn(async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    outbound.push(url);
    const body = url.includes('deepseek') ? DEEPSEEK_ANSWER : OPENAI_ANSWER;
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});
afterAll(() => { globalThis.fetch = realFetch; });

function ledger() {
  const begun: AiProviderCallBeginRecord[] = [];
  return { begun, accounting: new AiProviderCallAccounting({ begin: async (r) => { begun.push(r); }, settle: async () => undefined }) };
}
const config = (provider: BrainProvider): BrainRoleConfig => ({
  provider, apiKey: 'test-only', model: provider === 'OPENAI' ? OPENAI_LUNA_MODEL : DEEPSEEK_FLASH_MODEL,
  reasoningEffort: provider === 'OPENAI' ? 'low' : 'none', timeoutMs: 5_000, maxOutputTokens: 64, maxRetries: 0,
});
const REQUEST = { instructions: 'synthetic', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false }, data: '<x>synthetic</x>', maxTokens: 64 };
function call(role: BrainRole, provider: BrainProvider, userId: string | null, coverage: CognitiveProviderCoverage, disclosure?: ProviderDisclosureCoverage) {
  const { begun, accounting } = ledger();
  const client = createStructuredBrain(role, config(provider), 'CU_SEGMENTATION', accounting, coverage, disclosure);
  const work = () => client.complete(REQUEST, { timeout: 5_000, maxRetries: 0, signal: new AbortController().signal });
  return { begun, result: userId === null ? work() : runWithAiUsageAttribution({ userId }, work) };
}

describe('ISR-01 B-3 / DEC-18: cognitive analysis bound to the provider of the consent in force', () => {
  it('classifies every brain role; the analysis roles are exactly the person-knowledge-forming ones', () => {
    // ISR-01 Stage 2: nine, and the unified INTERPRETATION and the CONSOLIDATION; Stage 3: the STEWARDSHIP - all form knowledge about the person.
    // Stage 6B: the INITIATIVE, which reads what is known of them.
    expect(ANALYSIS_ROLES).toHaveLength(13);
    expect(ANALYSIS_ROLES).toEqual(expect.arrayContaining(['CU_SEGMENTATION', 'FOCUS_RESOLUTION', 'THREAD_CONTINUITY', 'HYPOTHESIS_INTENT_EXTRACTION',
      'HYPOTHESIS_EVIDENCE_ASSOCIATION', 'HYPOTHESIS_CANDIDATE_GENERATION', 'PERSONAL_UNDERSTANDING_CAPTURE', 'LIVE_ATTENTION', 'INTERPRETATION', 'CONSOLIDATION', 'STEWARDSHIP', 'INITIATIVE']));
    expect(Object.entries(BRAIN_ROLES).filter(([, r]) => r.consent !== 'COGNITIVE_ANALYSIS').map(([k, r]) => [k, r.consent])).toEqual([
      ['SHARED_SEMANTIC_READING', 'SHARED_WORLD'], ['SHARED_KNOWLEDGE_RECALL', 'SHARED_WORLD'], ['SHARED_SPATIAL_PLACEMENT', 'SHARED_WORLD'],
      ['SHARED_DISCLOSURE_JUDGE', 'SHARED_WORLD'], ['PUBLIC_SEMANTIC_INTERPRETATION', 'PUBLIC_WORLD'], ['FORGETTING_CONSENT', 'REPLY'],
    ]);
  });

  it.each(ANALYSIS_ROLES)('%s: DeepSeek selected for a GRANTED (V1, OpenAI) person is refused BEFORE sending - zero outbound requests, no ledger row', async (role) => {
    const asked: Array<[string, BrainProvider]> = [];
    const { begun, result } = call(role, 'DEEPSEEK', GRANTED, coverageOf(asked));
    await expect(result).rejects.toEqual(expect.objectContaining({ name: 'CognitiveProviderNotCoveredError', provider: 'DEEPSEEK', refusal: 'NOT_COVERED' }));
    expect(outbound).toEqual([]);
    expect(begun).toEqual([]);
    expect(asked).toEqual([[GRANTED, 'DEEPSEEK']]);
  });

  it.each(ANALYSIS_ROLES)('%s: OpenAI selected for the same GRANTED person passes - one request, to OpenAI', async (role) => {
    const { begun, result } = call(role, 'OPENAI', GRANTED, coverageOf());
    await expect(result).resolves.toEqual(expect.objectContaining({ content: '{"ok":true}' }));
    expect(outbound).toHaveLength(1);
    expect(outbound[0]).toMatch(/^https:\/\/api\.openai\.com\/v1\/responses/u);
    expect(begun).toHaveLength(1);
  });

  it('the refusal is the binding\'s: a consent naming DeepSeek (a future version, granted) lets the DeepSeek call through, and refuses OpenAI', async () => {
    const deepseek = call('CU_SEGMENTATION', 'DEEPSEEK', FUTURE, coverageOf());
    await expect(deepseek.result).resolves.toEqual(expect.objectContaining({ content: '{"ok":true}' }));
    expect(outbound).toHaveLength(1);
    expect(outbound[0]).toMatch(/deepseek/u);
    outbound = [];
    await expect(call('CU_SEGMENTATION', 'OPENAI', FUTURE, coverageOf()).result).rejects.toBeInstanceOf(CognitiveProviderNotCoveredError);
    expect(outbound).toEqual([]);
  });

  it('no consent in force (NOT_GRANTED after installation): every provider is refused before sending', async () => {
    for (const provider of ['OPENAI', 'DEEPSEEK'] as const) {
      await expect(call('THREAD_CONTINUITY', provider, NEVER, coverageOf()).result).rejects.toEqual(expect.objectContaining({ refusal: 'NOT_COVERED' }));
    }
    expect(outbound).toEqual([]);
  });

  it('fail-closed: no attributed person, or no answer from the database, refuses before sending', async () => {
    await expect(call('FOCUS_RESOLUTION', 'OPENAI', null, coverageOf()).result).rejects.toEqual(expect.objectContaining({ refusal: 'UNATTRIBUTED' }));
    const down: CognitiveProviderCoverage = { covered: async () => { throw new Error('down'); } };
    await expect(call('FOCUS_RESOLUTION', 'OPENAI', GRANTED, down).result).rejects.toEqual(expect.objectContaining({ refusal: 'COVERAGE_UNAVAILABLE' }));
    expect(outbound).toEqual([]);
  });

  it('the Shared and Public Worlds\' roles are not under the Personal analysis consent: not asked (ISR-01 AI-01: their own disclosure is)', async () => {
    const asked: Array<[string, BrainProvider]> = [];
    const disclosure: ProviderDisclosureCoverage = { covered: async () => true };
    await expect(call('SHARED_SEMANTIC_READING', 'DEEPSEEK', NEVER, coverageOf(asked), disclosure).result).resolves.toEqual(expect.objectContaining({ content: '{"ok":true}' }));
    expect(asked).toEqual([]);
    expect(outbound).toHaveLength(1);
  });

  it('the knowledge / Reading index embedder (OpenAI) is bound too: refused before embedding without a consent naming OpenAI', async () => {
    const embedded: string[][] = [];
    const inner: ReadingEmbedder = { configuration: { model: 'text-embedding-3-small', dimensions: 768 }, embed: async (texts) => { embedded.push([...texts]); return texts.map(() => [1]); } };
    const bound = bindReadingEmbedderToConsent(inner, () => coverageOf());
    expect(bound.configuration).toBe(inner.configuration);
    await expect(runWithAiUsageAttribution({ userId: NEVER }, () => bound.embed(['synthetic'], { timeoutMs: 100 }))).rejects.toBeInstanceOf(CognitiveProviderNotCoveredError);
    expect(embedded).toEqual([]);
    await expect(runWithAiUsageAttribution({ userId: GRANTED }, () => bound.embed(['synthetic'], { timeoutMs: 100 }))).resolves.toEqual([[1]]);
    expect(embedded).toEqual([['synthetic']]);
  });

  it('the database read: the person and provider are sent; anything but a boolean is no answer', async () => {
    const rpc = jest.fn(async () => true as unknown);
    await expect(supabaseCognitiveProviderCoverage({ rpc } as never).covered(GRANTED, 'OPENAI')).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith('server_cognitive_provider_covered_v1', { p_user_id: GRANTED, p_provider: 'OPENAI' });
    rpc.mockResolvedValueOnce(null);
    await expect(supabaseCognitiveProviderCoverage({ rpc } as never).covered(GRANTED, 'OPENAI')).rejects.toThrow('COGNITIVE_PROVIDER_COVERAGE_INTEGRITY');
  });
});
