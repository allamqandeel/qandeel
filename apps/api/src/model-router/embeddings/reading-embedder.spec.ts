import { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import { OPENAI_EMBEDDING_MODEL } from '../providers/openai/openai-client';
import { fakeReadingEmbedder, fakeVector } from './fake-reading-embedder';
import { openAIReadingEmbedder, readVectors, type OpenAIEmbeddingsClient } from './openai-reading-embedder';
import { createReadingEmbedder, DEFAULT_READING_EMBEDDING_DIMENSIONS, readingQueryText, readReadingEmbeddingsSettings, ReadingEmbeddingUnavailableError } from './reading-embedder';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214): the Reading embedder seam. FAKE transports only - no key, no network.
describe('CTKL-01 Reading embedder (0214)', () => {
  const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async () => undefined });

  it('is off unless READING_EMBEDDINGS=openai, and a misconfiguration stops the API rather than guessing', () => {
    expect(readReadingEmbeddingsSettings({})).toBeNull();
    expect(readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'off' })).toBeNull();
    expect(readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai' })).toEqual({
      configuration: { model: OPENAI_EMBEDDING_MODEL, dimensions: DEFAULT_READING_EMBEDDING_DIMENSIONS },
      queryTimeoutMs: 1_200, indexTimeoutMs: 15_000, indexIntervalMs: 30_000, meaningMinSimilarity: null,
    });
    // CTKL-01 (0215): the meaning door's floor is configuration measured on labelled synthetic data; absent = uncalibrated.
    expect(readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai', READING_MEANING_MIN_SIMILARITY: '0.31' })?.meaningMinSimilarity).toBe(0.31);
    for (const dimensions of ['512', '768', '1536']) {
      expect(readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: dimensions })?.configuration.dimensions).toBe(Number(dimensions));
    }
    for (const environment of [
      { READING_EMBEDDINGS: 'fake' }, { READING_EMBEDDINGS: 'deepseek' }, { READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: '1024' },
      { READING_EMBEDDINGS: 'openai', READING_EMBEDDING_QUERY_TIMEOUT_MS: '50' }, { READING_EMBEDDINGS: 'openai', READING_EMBEDDING_INDEX_INTERVAL_MS: 'soon' },
      { READING_EMBEDDINGS: 'openai', READING_MEANING_MIN_SIMILARITY: '1.5' }, { READING_EMBEDDINGS: 'openai', READING_MEANING_MIN_SIMILARITY: 'high' },
    ]) expect(() => readReadingEmbeddingsSettings(environment)).toThrow();
  });

  it('uses the brain\'s own qualification gate: never in production, synthetic data only, a key required', () => {
    const settings = readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai' });
    if (settings === null) throw new Error('expected settings');
    expect(() => createReadingEmbedder(settings, { NODE_ENV: 'production', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'test-only' }, accounting)).toThrow(/production/u);
    expect(() => createReadingEmbedder(settings, { OPENAI_API_KEY: 'test-only' }, accounting)).toThrow(/SYNTHETIC_ONLY/u);
    expect(() => createReadingEmbedder(settings, { OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' }, accounting)).toThrow(/OPENAI_API_KEY/u);
  });

  it('sends one call per batch with the configured model and dimensions, float encoding, zero retries and the caller\'s bound', async () => {
    const create = jest.fn(async (body: { input: string[]; dimensions: number }) => ({
      data: body.input.map((text, index) => ({ index, embedding: fakeVector(text, body.dimensions) })).reverse(),
      usage: { prompt_tokens: 3, total_tokens: 3 },
    }));
    const embedder = openAIReadingEmbedder({ embeddings: { create } } as unknown as OpenAIEmbeddingsClient, { model: OPENAI_EMBEDDING_MODEL, dimensions: 512 });
    const signal = new AbortController().signal;
    const vectors = await embedder.embed(['الشغل', 'المدير'], { timeoutMs: 900, signal });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ model: OPENAI_EMBEDDING_MODEL, input: ['الشغل', 'المدير'], dimensions: 512, encoding_format: 'float' }, { timeout: 900, maxRetries: 0, signal });
    // Answers are placed by their index, not their position.
    expect(vectors).toEqual([fakeVector('الشغل', 512), fakeVector('المدير', 512)]);
    await expect(embedder.embed([], { timeoutMs: 900 })).rejects.toBeInstanceOf(ReadingEmbeddingUnavailableError);
    await expect(embedder.embed(['  '], { timeoutMs: 900 })).rejects.toBeInstanceOf(ReadingEmbeddingUnavailableError);
    await expect(embedder.embed(Array.from({ length: 65 }, () => 'x'), { timeoutMs: 900 })).rejects.toBeInstanceOf(ReadingEmbeddingUnavailableError);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('reads the answer without trust: one vector per input, each index once, exact length, finite, never zero', () => {
    const v = [0.6, 0.8];
    expect(readVectors({ data: [{ index: 1, embedding: [0, 1] }, { index: 0, embedding: v }] }, 2, 2)).toEqual([v, [0, 1]]);
    for (const response of [
      {}, { data: null }, { data: [{ index: 0, embedding: v }] },
      { data: [{ index: 0, embedding: v }, { index: 0, embedding: v }] },
      { data: [{ index: 0, embedding: v }, { index: 2, embedding: v }] },
      { data: [{ index: 0, embedding: v }, { index: '1', embedding: v }] },
      { data: [{ index: 0, embedding: v }, { index: 1, embedding: [0.6] }] },
      { data: [{ index: 0, embedding: v }, { index: 1, embedding: [0, 0] }] },
      { data: [{ index: 0, embedding: v }, { index: 1, embedding: [Number.NaN, 1] }] },
      { data: [{ index: 0, embedding: v }, { index: 1, embedding: 'AAAA' }] },
    ]) expect(() => readVectors(response as never, 2, 2)).toThrow(ReadingEmbeddingUnavailableError);
  });

  it('the FAKE embedder is deterministic, unit-length, and shares direction exactly as far as texts share words', async () => {
    const embedder = fakeReadingEmbedder(768);
    const [a, b, c] = await embedder.embed(['الضغط في الشغل', 'الضغط في الشغل', 'رحلة البحر'], { timeoutMs: 10 });
    expect(a).toEqual(b);
    expect(Math.hypot(...a)).toBeCloseTo(1, 10);
    const dot = (x: number[], y: number[]) => x.reduce((sum, value, i) => sum + value * y[i], 0);
    expect(dot(a, b)).toBeCloseTo(1, 10);
    expect(dot(a, c)).toBeLessThan(dot(a, b));
    expect(embedder.calls).toBe(1);
    await expect(fakeReadingEmbedder(512, { fail: () => true }).embed(['x'], { timeoutMs: 10 })).rejects.toBeInstanceOf(ReadingEmbeddingUnavailableError);
  });

  it('the meaning query is the turn\'s own words, unchanged; an empty turn has none', () => {
    expect(readingQueryText('  كلمني عن الشغل  ')).toBe('كلمني عن الشغل');
    expect(readingQueryText('   ')).toBeNull();
  });
});
