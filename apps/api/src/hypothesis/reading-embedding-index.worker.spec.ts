import { currentAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { fakeReadingEmbedder } from '../model-router/embeddings/fake-reading-embedder';
import type { ReadingEmbedder } from '../model-router/embeddings/reading-embedder';
import { readingQueryEmbedding } from './reading-query-embedding';
import { ReadingEmbeddingIndexWorker, runReadingEmbeddingIndexCycle, type ReadingEmbeddingIndexRpc, type ReadingEmbeddingWorkItem } from './reading-embedding-index.worker';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214): the index cycle and the turn's query embedding. FAKE embedder only.
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const H = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const SHA = 'a'.repeat(64);
const item = (user: string, n: number): ReadingEmbeddingWorkItem => ({ user_id: user, hypothesis_id: H(n), embedding_text: `reading ${n}`, content_sha256: SHA });

function api(work: unknown, record: (body: Record<string, unknown>) => unknown = (body) => (body.p_entries as unknown[]).length) {
  const calls: Array<{ name: string; body: Record<string, unknown> }> = [];
  const rpc = jest.fn(async (name: string, body: Record<string, unknown>) => { calls.push({ name, body }); return name === "server_read_reading_embedding_work_v1" ? work : record(body); });
  return { calls, rpc: rpc as unknown as ReadingEmbeddingIndexRpc["rpc"] };
}

describe('CTKL-01 Reading embedding index cycle (0214)', () => {
  it('reads one batch of the configured model and dimensions, embeds each person in one call under their own attribution, and records', async () => {
    const payers: Array<string | undefined> = [];
    const inner = fakeReadingEmbedder(768);
    const embedder: ReadingEmbedder = { configuration: inner.configuration, embed: (texts, options) => { payers.push(currentAiUsageAttribution()?.userId); return inner.embed(texts, options); } };
    const server = api([item(A, 1), item(B, 2), item(A, 3)]);
    await expect(runReadingEmbeddingIndexCycle(server, embedder, 5_000)).resolves.toEqual({ read: 3, recorded: 3, failedPeople: 0 });
    expect(server.calls[0]).toEqual({ name: 'server_read_reading_embedding_work_v1', body: { p_embedding_model: 'text-embedding-3-small', p_dimensions: 768, p_limit: 64 } });
    expect(payers).toEqual([A, B]);
    const records = server.calls.filter(({ name }) => name === 'server_record_reading_embeddings_v1');
    expect(records.map(({ body }) => body.p_user_id)).toEqual([A, B]);
    expect((records[0].body.p_entries as Array<{ hypothesisId: string; contentSha256: string; embedding: number[] }>).map((e) => [e.hypothesisId, e.contentSha256, e.embedding.length]))
      .toEqual([[H(1), SHA, 768], [H(3), SHA, 768]]);
  });

  it('is fail-soft per person: one person\'s failure leaves their Readings as work and never holds another person back', async () => {
    const inner = fakeReadingEmbedder(768);
    const embedder: ReadingEmbedder = { configuration: inner.configuration, embed: (texts, options) => (currentAiUsageAttribution()?.userId === A ? Promise.reject(new Error('down')) : inner.embed(texts, options)) };
    const server = api([item(A, 1), item(B, 2)]);
    await expect(runReadingEmbeddingIndexCycle(server, embedder, 5_000)).resolves.toEqual({ read: 2, recorded: 1, failedPeople: 1 });
    expect(server.calls.filter(({ name }) => name === 'server_record_reading_embeddings_v1').map(({ body }) => body.p_user_id)).toEqual([B]);
  });

  it('refuses malformed work whole, and counts an impossible record answer as that person failing', async () => {
    for (const work of [null, [{ ...item(A, 1), user_id: 'x' }], [{ ...item(A, 1), content_sha256: 'short' }], [{ ...item(A, 1), embedding_text: ' ' }], Array.from({ length: 65 }, (_, i) => item(A, i))]) {
      await expect(runReadingEmbeddingIndexCycle(api(work), fakeReadingEmbedder(768), 5_000)).rejects.toThrow('READING_EMBEDDING_WORK_INTEGRITY');
    }
    await expect(runReadingEmbeddingIndexCycle(api([item(A, 1)], () => 2), fakeReadingEmbedder(768), 5_000)).resolves.toEqual({ read: 1, recorded: 0, failedPeople: 1 });
  });

  it('an unchanged Reading is no longer work: a second cycle over an empty work list embeds nothing', async () => {
    const embedder = fakeReadingEmbedder(768);
    await expect(runReadingEmbeddingIndexCycle(api([]), embedder, 5_000)).resolves.toEqual({ read: 0, recorded: 0, failedPeople: 0 });
    expect(embedder.calls).toBe(0);
  });

  it('the worker is off under test and without READING_EMBEDDINGS', async () => {
    const worker = new ReadingEmbeddingIndexWorker({ rpc: jest.fn() } as never, fakeReadingEmbedder(768));
    expect(worker.enabled).toBe(false);
    worker.onModuleInit();
    await expect(worker.runOnce()).resolves.toBeNull();
    worker.onModuleDestroy();
  });
});

describe('CTKL-01 the turn\'s meaning query (0214)', () => {
  it('QUERIED with the configured model and dimensions; NO_QUERY for an empty turn without a call; DEGRADED on failure, never a throw', async () => {
    const embedder = fakeReadingEmbedder(768);
    const query = readingQueryEmbedding(embedder, 1_000, 1);
    const queried = await query.embedQuery('الشغل');
    expect(queried.state).toBe('QUERIED');
    if (queried.state === 'QUERIED') expect(queried.query).toMatchObject({ model: 'text-embedding-3-small', dimensions: 768, meaningLimit: 1 });
    // CTKL-01 (0218): k is configuration, never fixed: whatever k is configured travels unchanged to the read.
    for (const k of [3, 8, 64]) {
      const outcome = await readingQueryEmbedding(fakeReadingEmbedder(768), 1_000, k).embedQuery('الشغل');
      expect(outcome.state === 'QUERIED' ? outcome.query.meaningLimit : null).toBe(k);
    }
    await expect(query.embedQuery('   ')).resolves.toEqual({ state: 'NO_QUERY' });
    expect(embedder.calls).toBe(1);
    await expect(readingQueryEmbedding(fakeReadingEmbedder(768, { fail: () => true }), 1_000, 1).embedQuery('x')).resolves.toEqual({ state: 'DEGRADED' });
    const wrongLength: ReadingEmbedder = { configuration: embedder.configuration, embed: async () => [[1, 0]] };
    await expect(readingQueryEmbedding(wrongLength, 1_000, 1).embedQuery('x')).resolves.toEqual({ state: 'DEGRADED' });
  });

  it('CTKL-01 (0218): with no meaning door limit configured the door is UNCALIBRATED - nothing is embedded, nothing is spent', async () => {
    const embedder = fakeReadingEmbedder(768);
    const query = readingQueryEmbedding(embedder, 1_000, null);
    await expect(query.embedQuery('الشغل')).resolves.toEqual({ state: 'UNCALIBRATED' });
    await expect(query.embedQuery('   ')).resolves.toEqual({ state: 'NO_QUERY' });
    expect(embedder.calls).toBe(0);
  });

  it('a slow provider is cut at the timeout and aborted', async () => {
    let aborted = false;
    const slow: ReadingEmbedder = { configuration: fakeReadingEmbedder(768).configuration, embed: (_texts, options) => new Promise((_, reject) => { options.signal?.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); }); }) };
    const started = Date.now();
    await expect(readingQueryEmbedding(slow, 60, 1).embedQuery('x')).resolves.toEqual({ state: 'DEGRADED' });
    expect(aborted).toBe(true);
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});
