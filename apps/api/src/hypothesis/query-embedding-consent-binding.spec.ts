// ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): the turn's QUERY EMBEDDING - the reply's knowledge
// retrieval (RETRIEVAL, DEC-16) - is bound to the providers of the person's cognitive-analysis consent in force, asked
// BEFORE the turn's words are sent. Not covered: nothing is sent and the meaning door answers NOT_COVERED (its own outcome,
// not DEGRADED); the reply's read goes on without it. Counting fakes only: no provider, no network.
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { bindReadingEmbedderToConsent, type CognitiveProviderCoverage } from '../model-router/cognitive-provider-binding';
import { fakeReadingEmbedder } from '../model-router/embeddings/fake-reading-embedder';
import type { BrainProvider } from '../model-router/brain-provider';
import { productionReadingQueryEmbedding, readingQueryEmbedding } from './reading-query-embedding';

const GRANTED = '11111111-1111-4111-8111-111111111111'; // the consent in force names OpenAI (COGNITIVE_ANALYSIS_V1, or the transition)
const NEVER = '22222222-2222-4222-8222-222222222222';   // NOT_GRANTED / WITHDRAWN: no consent in force, no provider
const IN_FORCE: Record<string, readonly BrainProvider[]> = { [GRANTED]: ['OPENAI'], [NEVER]: [] };

function coverageOf(asked: Array<[string, BrainProvider]> = []): CognitiveProviderCoverage {
  return { covered: async (userId, provider) => { asked.push([userId, provider]); return (IN_FORCE[userId] ?? []).includes(provider); } };
}
const asPerson = <T>(userId: string, work: () => Promise<T>) => runWithAiUsageAttribution({ userId }, work);
const TURN = 'كلمني عن الشغل والمدير';

describe('ISR-01 G2 §3: the query embedding is bound to the cognitive-analysis consent, checked before sending', () => {
  it('not covered: NOT_COVERED and 0 provider requests; covered: one request; NEGATIVE CONTROL: unbound, the same person is sent', async () => {
    const inner = fakeReadingEmbedder(768);
    const asked: Array<[string, BrainProvider]> = [];
    const query = readingQueryEmbedding(bindReadingEmbedderToConsent(inner, () => coverageOf(asked)), 1_000, 'OPEN');
    await expect(asPerson(NEVER, () => query.embedQuery(TURN))).resolves.toEqual({ state: 'NOT_COVERED' });
    expect(inner.calls).toBe(0);
    expect(asked).toEqual([[NEVER, 'OPENAI']]);
    await expect(asPerson(GRANTED, () => query.embedQuery(TURN))).resolves.toMatchObject({ state: 'QUERIED' });
    expect(inner.calls).toBe(1);

    const unbound = fakeReadingEmbedder(768);
    await expect(asPerson(NEVER, () => readingQueryEmbedding(unbound, 1_000, 'OPEN').embedQuery(TURN))).resolves.toMatchObject({ state: 'QUERIED' });
    expect(unbound.calls).toBe(1); // without the binding the words of a person with no consent in force would leave
  });

  it('N refusals in a row: each answered NOT_COVERED at once, never cached, never a request', async () => {
    const inner = fakeReadingEmbedder(768);
    const asked: Array<[string, BrainProvider]> = [];
    const query = readingQueryEmbedding(bindReadingEmbedderToConsent(inner, () => coverageOf(asked)), 1_000, 'OPEN');
    for (let i = 0; i < 5; i += 1) await expect(asPerson(NEVER, () => query.embedQuery(`${TURN} ${i}`))).resolves.toEqual({ state: 'NOT_COVERED' });
    expect([inner.calls, asked.length]).toEqual([0, 5]);
  });

  it('a technical failure stays DEGRADED, never NOT_COVERED: an unanswerable or unattributed coverage read sends nothing either', async () => {
    const inner = fakeReadingEmbedder(768);
    const down = readingQueryEmbedding(bindReadingEmbedderToConsent(inner, () => ({ covered: async () => { throw new Error('database unavailable'); } })), 1_000, 'OPEN');
    await expect(asPerson(GRANTED, () => down.embedQuery(TURN))).resolves.toEqual({ state: 'DEGRADED' });
    const bound = readingQueryEmbedding(bindReadingEmbedderToConsent(inner, () => coverageOf()), 1_000, 'OPEN');
    await expect(bound.embedQuery(TURN)).resolves.toEqual({ state: 'DEGRADED' }); // no attribution: fail-closed
    const failing = readingQueryEmbedding(bindReadingEmbedderToConsent(fakeReadingEmbedder(768, { fail: () => true }), () => coverageOf()), 1_000, 'OPEN');
    await expect(asPerson(GRANTED, () => failing.embedQuery(TURN))).resolves.toEqual({ state: 'DEGRADED' });
    expect(inner.calls).toBe(0);
  });

  it('the coverage read is inside the query\'s own timeout: a hanging answer ends at the bound, with no request', async () => {
    const inner = fakeReadingEmbedder(768);
    const hanging = readingQueryEmbedding(bindReadingEmbedderToConsent(inner, () => ({ covered: () => new Promise<boolean>(() => undefined) })), 50, 'OPEN');
    const started = Date.now();
    await expect(asPerson(GRANTED, () => hanging.embedQuery(TURN))).resolves.toEqual({ state: 'DEGRADED' });
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(inner.calls).toBe(0);
  });

  it('the production composition is bound: not covered, no request leaves the process (recording transport)', async () => {
    const realFetch = globalThis.fetch;
    const outbound: string[] = [];
    globalThis.fetch = jest.fn(async (input: string | URL | Request) => {
      outbound.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      return new Response('{}', { status: 500 });
    }) as typeof fetch;
    try {
      const environment = { NODE_ENV: 'test', READING_EMBEDDINGS: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'test-only' } as NodeJS.ProcessEnv;
      const asked: Array<[string, BrainProvider]> = [];
      const query = productionReadingQueryEmbedding(environment, () => coverageOf(asked));
      expect(query).not.toBeNull();
      await expect(asPerson(NEVER, () => query!.embedQuery(TURN))).resolves.toEqual({ state: 'NOT_COVERED' });
      expect(asked).toEqual([[NEVER, 'OPENAI']]);
      expect(outbound).toEqual([]);
      expect(productionReadingQueryEmbedding({ NODE_ENV: 'test' } as NodeJS.ProcessEnv, () => coverageOf())).toBeNull(); // off: unchanged
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
