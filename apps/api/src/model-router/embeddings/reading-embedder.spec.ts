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
      meaningDoor: 'OPEN', queryTimeoutMs: 1_200, indexTimeoutMs: 15_000, indexIntervalMs: 30_000,
    });
    // CTKL-01 (C-18, the TASK 6 product-outcome correction): with the embedder configured the meaning door is OPEN unless the
    // operator closes it (READING_MEANING_DOOR=closed, the safety switch); it has no k to configure - the settings carry none.
    expect(Object.keys(readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai' }) ?? {})).not.toContain('meaningDoorLimit');
    for (const [value, door] of [['', 'OPEN'], ['  ', 'OPEN'], ['closed', 'CLOSED'], ['CLOSED', 'CLOSED'], [' Closed ', 'CLOSED'], ['open', 'OPEN'], [' Open ', 'OPEN']]) {
      expect(readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: value })?.meaningDoor).toBe(door);
    }
    expect(() => readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR_LIMIT: '1' })).toThrow(/READING_MEANING_DOOR=open/u);
    // CTKL-01 (0216): one approved configuration - 768 dimensions, the default; every other length stops the API.
    expect(DEFAULT_READING_EMBEDDING_DIMENSIONS).toBe(768);
    expect(readReadingEmbeddingsSettings({ READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: '768' })?.configuration.dimensions).toBe(768);
    for (const environment of [
      { READING_EMBEDDINGS: 'fake' }, { READING_EMBEDDINGS: 'deepseek' }, { READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: '1024' },
      { READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: '512' }, { READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: '1536' },
      { READING_EMBEDDINGS: 'openai', READING_EMBEDDING_QUERY_TIMEOUT_MS: '50' }, { READING_EMBEDDINGS: 'openai', READING_EMBEDDING_INDEX_INTERVAL_MS: 'soon' },
      // CTKL-01 (0227): the retired k stops the API at ANY value, the old valid ones included (1, 8, 16, 64): no operator may
      // believe a fixed count still applies.
      ...['0', '1', '8', '16', '64', '65', '2.5', 'many'].map((k) => ({ READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR_LIMIT: k })),
      // The retired floor (0215) stops the API: it no longer means anything, and no operator may believe a floor applies.
      { READING_EMBEDDINGS: 'openai', READING_MEANING_MIN_SIMILARITY: '0.31' },
      // The gate takes exactly open or closed: a k, a boolean or a typo stops the API.
      ...['1', '16', 'true', 'yes', 'opened'].map((value) => ({ READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: value })),
      { READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open', READING_MEANING_DOOR_LIMIT: '1' },
      { READING_EMBEDDINGS: 'openai', READING_MEANING_MIN_SIMILARITY: '0.31', READING_MEANING_DOOR_LIMIT: '1' },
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
    const embedder = openAIReadingEmbedder({ embeddings: { create } } as unknown as OpenAIEmbeddingsClient, { model: OPENAI_EMBEDDING_MODEL, dimensions: 768 });
    const signal = new AbortController().signal;
    const vectors = await embedder.embed(['الشغل', 'المدير'], { timeoutMs: 900, signal });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ model: OPENAI_EMBEDDING_MODEL, input: ['الشغل', 'المدير'], dimensions: 768, encoding_format: 'float' }, { timeout: 900, maxRetries: 0, signal });
    // Answers are placed by their index, not their position.
    expect(vectors).toEqual([fakeVector('الشغل', 768), fakeVector('المدير', 768)]);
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
    await expect(fakeReadingEmbedder(768, { fail: () => true }).embed(['x'], { timeoutMs: 10 })).rejects.toBeInstanceOf(ReadingEmbeddingUnavailableError);
  });

  it('the meaning query is the turn\'s own words, unchanged; an empty turn has none', () => {
    expect(readingQueryText('  كلمني عن الشغل  ')).toBe('كلمني عن الشغل');
    expect(readingQueryText('   ')).toBeNull();
  });
});
