import { currentAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { ActivationMode } from '../../cognition/cognition.types';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import { fakeReadingEmbedder } from '../../model-router/embeddings/fake-reading-embedder';
import { openAIReadingEmbedder, type OpenAIEmbeddingsClient } from '../../model-router/embeddings/openai-reading-embedder';
import { EMBEDDING_PURPOSE_HEADER, type ReadingEmbedder, type ReadingEmbeddingConfiguration } from '../../model-router/embeddings/reading-embedder';
import type { StewardshipBinding } from './stewardship-binding';
import {
  attachTopicVectors, refreshTopicVectors, sha256Hex, STEWARDSHIP_TOPIC_EMBEDDING_PURPOSE, topicEmbeddingText,
  type StewardshipTopicVectorDeps, type TopicVectorRow, type TopicVectorStore,
} from './stewardship-topic-vectors';
import { readTopicVectorRows, type StewardshipStore, type StewardshipTrigger } from './stewardship.repository';
import { StewardshipWorker, type StewardshipGate } from './stewardship.worker';
import { EPISODE, SESSION_A, T, U, topic, unit, world } from './stewardship-world.fixture';
import type { StewardshipWorld } from './stewardship.types';

// Every sentence is synthetic. No provider and no database is reached: the "database" is an in-memory stand-in of 0284.

const USER = 'dddddddd-dddd-5ddd-8ddd-ddddddddddd1';
const CONFIG: ReadingEmbeddingConfiguration = { model: 'text-embedding-3-small', dimensions: 768 };
const vec = (seed: number): number[] => Array.from({ length: 768 }, (_, i) => (i === seed % 768 ? 1 : 0.001));

/** An in-memory 0284: each topic's current text (as the database would compute it), released or not, and its stored vector. */
function vectorDb(topics: { threadId: string; text: string | null; released?: boolean; stored?: { sha: string; vector: number[] } | null }[]) {
  const rows = new Map(topics.map((t) => [t.threadId, { ...t, released: t.released ?? true, stored: t.stored ?? null }]));
  const reads: string[][] = [];
  const writes: { threadId: string; sha: string; vector: readonly number[] | null; epoch: number }[] = [];
  const store: TopicVectorStore = {
    readTopicVectors: jest.fn(async (_user: string, ids: readonly string[]) => {
      reads.push([...ids]);
      return ids.flatMap((id): TopicVectorRow[] => {
        const row = rows.get(id);
        if (row === undefined || !row.released || row.text === null) return [];
        const sha = sha256Hex(row.text);
        const state = row.stored === null ? 'MISSING' : row.stored.sha === sha ? 'CURRENT' : 'STALE';
        const known = [...rows.values()].some((r) => r.stored?.sha === sha);
        return [{ threadId: id, contentSha256: sha, state, embedding: state === 'CURRENT' ? row.stored!.vector : null, vectorKnown: known }];
      });
    }),
    recordTopicVector: jest.fn(async (_user: string, epoch: number, threadId: string, _c: ReadingEmbeddingConfiguration, sha: string, vector: readonly number[] | null) => {
      writes.push({ threadId, sha, vector, epoch });
      const row = rows.get(threadId);
      if (row === undefined || !row.released || row.text === null) return 'NOT_FOUND';
      if (sha256Hex(row.text) !== sha) return 'STALE';
      if (row.stored?.sha === sha) return 'DUPLICATE';
      const reused = [...rows.values()].find((r) => r.stored?.sha === sha)?.stored?.vector;
      if (vector === null && reused === undefined) return 'NEEDS_VECTOR';
      const had = row.stored !== null;
      row.stored = { sha, vector: vector === null ? reused! : [...vector] };
      return vector === null ? 'REUSED' : had ? 'REPLACED' : 'RECORDED';
    }),
  };
  return { store, rows, reads, writes };
}

function recordingEmbedder(inner: ReadingEmbedder = fakeReadingEmbedder(768)) {
  const batches: { texts: string[]; purpose: unknown; payer: unknown }[] = [];
  const embedder: ReadingEmbedder = {
    configuration: inner.configuration,
    embed: async (texts, options) => {
      batches.push({ texts: [...texts], purpose: options.purpose, payer: currentAiUsageAttribution()?.userId });
      return inner.embed(texts, options);
    },
  };
  return { embedder, batches };
}

const deps = (store: TopicVectorStore, embedder: ReadingEmbedder | null): StewardshipTopicVectorDeps =>
  ({ store, configuration: CONFIG, timeoutMs: 5_000, createEmbedder: () => embedder });

const A = topic(T(1), 'German course', 'learning German for the move', [unit(U(1), 'x')]);
const B = topic(T(2), 'moving abroad', null, [unit(U(2), 'y')]);
const C = topic(T(3), null, 'a plan to find a flat', [unit(U(3), 'z')]);
const RUN = { userId: USER, epoch: 4 };

describe('TOPIC text format 1', () => {
  it('is the name and the gist as the world released them, one line feed, an absent part left out', () => {
    expect(topicEmbeddingText(A)).toBe('German course\nlearning German for the move');
    expect(topicEmbeddingText(B)).toBe('moving abroad');
    expect(topicEmbeddingText(C)).toBe('a plan to find a flat');
    expect(topicEmbeddingText({ name: null, gist: null })).toBeNull();
    expect(topicEmbeddingText({ name: '', gist: '' })).toBeNull();
  });
});

describe('the merge (attachTopicVectors)', () => {
  const w = world([A, B, C]);
  const shaA = sha256Hex(topicEmbeddingText(A)!);
  const shaB = sha256Hex(topicEmbeddingText(B)!);

  it('attaches a CURRENT vector whose digest is the world text\'s', () => {
    const out = attachTopicVectors(w, [{ threadId: T(1), contentSha256: shaA, state: 'CURRENT', embedding: vec(1), vectorKnown: true }], 768);
    expect(out.topics[0].embedding).toEqual(vec(1));
    expect(out.topics[1].embedding).toBeNull();
  });

  it('missing: no row, or a MISSING row -> null', () => {
    const out = attachTopicVectors(w, [{ threadId: T(2), contentSha256: shaB, state: 'MISSING', embedding: null, vectorKnown: false }], 768);
    expect(out.topics.map((t) => t.embedding)).toEqual([null, null, null]);
  });

  it('stale: a STALE row is never used, even if a vector came with it; nor a CURRENT row of another digest', () => {
    const stale = attachTopicVectors(w, [{ threadId: T(1), contentSha256: shaA, state: 'STALE', embedding: vec(1), vectorKnown: true }], 768);
    expect(stale.topics[0].embedding).toBeNull();
    const other = attachTopicVectors(w, [{ threadId: T(1), contentSha256: shaB, state: 'CURRENT', embedding: vec(1), vectorKnown: true }], 768);
    expect(other.topics[0].embedding).toBeNull();
  });

  it('suppressed: a topic the read does not release (barred, not in force) gets none; a vector the world read carried is dropped', () => {
    const carried = world([{ ...A, embedding: vec(9) }, B]);
    expect(attachTopicVectors(carried, [], 768).topics.map((t) => t.embedding)).toEqual([null, null]);
  });

  it('a vector of another length is not used', () => {
    const out = attachTopicVectors(w, [{ threadId: T(1), contentSha256: shaA, state: 'CURRENT', embedding: [1, 0], vectorKnown: true }], 768);
    expect(out.topics[0].embedding).toBeNull();
  });
});

describe('the repository reader of 0284 rows (readTopicVectorRows)', () => {
  const sha = 'a'.repeat(64);
  it('keeps a well-formed row, the vector only when CURRENT and of the configured length', () => {
    const rows = readTopicVectorRows([
      { thread_id: T(1), content_sha256: sha, vector_state: 'CURRENT', embedding: vec(1), vector_known: true },
      { thread_id: T(2), content_sha256: sha, vector_state: 'STALE', embedding: vec(2), vector_known: true },
      { thread_id: T(3), content_sha256: null, vector_state: 'MISSING', embedding: null, vector_known: false },
    ], 768);
    expect(rows).toEqual([
      { threadId: T(1), contentSha256: sha, state: 'CURRENT', embedding: vec(1), vectorKnown: true },
      { threadId: T(2), contentSha256: sha, state: 'STALE', embedding: null, vectorKnown: true },
      { threadId: T(3), contentSha256: null, state: 'MISSING', embedding: null, vectorKnown: false },
    ]);
  });
  it('drops a malformed row; an answer that is no list is unreadable (null)', () => {
    expect(readTopicVectorRows([{ thread_id: T(1), content_sha256: 'XYZ', vector_state: 'CURRENT' }, { thread_id: T(1), content_sha256: sha, vector_state: 'WHATEVER' }, 7], 768)).toEqual([]);
    expect(readTopicVectorRows({ thread_id: T(1) }, 768)).toBeNull();
    expect(readTopicVectorRows([{ thread_id: T(1), content_sha256: sha, vector_state: 'CURRENT', embedding: [1, 0], vector_known: true }], 768)?.[0].embedding).toBeNull();
  });
});

describe('the compute step (refreshTopicVectors)', () => {
  it('embeds ONLY the missing and stale topics, in one tagged request, and attaches what the database then holds', async () => {
    const shaA = sha256Hex(topicEmbeddingText(A)!);
    const db = vectorDb([
      { threadId: T(1), text: topicEmbeddingText(A), stored: { sha: shaA, vector: vec(1) } }, // CURRENT
      { threadId: T(2), text: topicEmbeddingText(B), stored: { sha: 'f'.repeat(64), vector: vec(2) } }, // STALE
      { threadId: T(3), text: topicEmbeddingText(C) }, // MISSING
    ]);
    const { embedder, batches } = recordingEmbedder();
    const { world: out, stats } = await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, B, C]), () => embedder);
    expect(batches).toHaveLength(1);
    expect(batches[0].texts).toEqual([topicEmbeddingText(B), topicEmbeddingText(C)]);
    expect(batches[0].purpose).toBe(STEWARDSHIP_TOPIC_EMBEDDING_PURPOSE);
    expect(db.writes.map((w) => [w.threadId, w.epoch])).toEqual([[T(2), 4], [T(3), 4]]);
    expect(stats).toMatchObject({ topics: 3, current: 1, stale: 1, missing: 1, embeddedTexts: 2, requests: 1, outcomes: { REPLACED: 1, RECORDED: 1 }, degraded: null, withVector: 3 });
    expect(out.topics.every((t) => t.embedding !== null && t.embedding.length === 768)).toBe(true);
    expect(out.topics[0].embedding).toEqual(vec(1));
  });

  it('a second run embeds nothing: every vector is current', async () => {
    const db = vectorDb([{ threadId: T(1), text: topicEmbeddingText(A) }, { threadId: T(2), text: topicEmbeddingText(B) }]);
    const { embedder, batches } = recordingEmbedder();
    await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, B]), () => embedder);
    expect(batches).toHaveLength(1);
    const again = await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, B]), () => embedder);
    expect(batches).toHaveLength(1);
    expect(again.stats).toMatchObject({ current: 2, missing: 0, stale: 0, requests: 0, withVector: 2 });
  });

  it('a renamed topic is stale and only it is re-embedded', async () => {
    const db = vectorDb([{ threadId: T(1), text: topicEmbeddingText(A) }, { threadId: T(2), text: topicEmbeddingText(B) }]);
    const { embedder, batches } = recordingEmbedder();
    await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, B]), () => embedder);
    const renamed = { ...B, name: 'living in Berlin' };
    db.rows.get(T(2))!.text = topicEmbeddingText(renamed);
    const out = await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, renamed]), () => embedder);
    expect(batches[1].texts).toEqual(['living in Berlin']);
    expect(out.stats).toMatchObject({ current: 1, stale: 1, requests: 1 });
  });

  it('batches by at most 64 texts, one text per distinct digest', async () => {
    const many = Array.from({ length: 70 }, (_, i) => topic(T(i + 1), `topic number ${i}`, null, [unit(U(i + 1), 'x')]));
    const twin = topic(T(71), 'topic number 0', null, [unit(U(71), 'x')]); // the same text as T(1)
    const db = vectorDb([...many, twin].map((t) => ({ threadId: t.threadId, text: topicEmbeddingText(t) })));
    const { embedder, batches } = recordingEmbedder();
    const { stats } = await refreshTopicVectors(deps(db.store, embedder), RUN, world([...many, twin]), () => embedder);
    expect(batches.map((b) => b.texts.length)).toEqual([64, 6]);
    expect(stats).toMatchObject({ embeddedTexts: 70, requests: 2, withVector: 71 });
  });

  it('a digest some vector of the person already has is reused by the writer: no provider call', async () => {
    const shaA = sha256Hex(topicEmbeddingText(A)!);
    const twin = topic(T(2), A.name, A.gist, [unit(U(2), 'y')]);
    const db = vectorDb([{ threadId: T(1), text: topicEmbeddingText(A), stored: { sha: shaA, vector: vec(1) } }, { threadId: T(2), text: topicEmbeddingText(twin) }]);
    const { embedder, batches } = recordingEmbedder();
    const { stats } = await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, twin]), () => embedder);
    expect(batches).toHaveLength(0);
    expect(db.writes).toEqual([{ threadId: T(2), sha: shaA, vector: null, epoch: 4 }]);
    expect(stats.outcomes).toEqual({ REUSED: 1 });
  });

  it('a suppressed topic (not released by the read) is never embedded nor written', async () => {
    const db = vectorDb([{ threadId: T(1), text: topicEmbeddingText(A) }, { threadId: T(2), text: topicEmbeddingText(B), released: false }, { threadId: T(3), text: topicEmbeddingText(C) }]);
    const { embedder, batches } = recordingEmbedder();
    const { world: out, stats } = await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, B, C]), () => embedder);
    expect(batches[0].texts).not.toContain(topicEmbeddingText(B));
    expect(db.writes.map((w) => w.threadId)).not.toContain(T(2));
    expect(out.topics[1].embedding).toBeNull();
    expect(stats.notReleased).toBe(1);
  });

  it('a world text the database disagrees with is never embedded (TEXT_MISMATCH)', async () => {
    const db = vectorDb([{ threadId: T(1), text: 'something else' }, { threadId: T(2), text: topicEmbeddingText(B) }, { threadId: T(3), text: topicEmbeddingText(C) }]);
    const { embedder, batches } = recordingEmbedder();
    const { stats } = await refreshTopicVectors(deps(db.store, embedder), RUN, world([A, B, C]), () => embedder);
    expect(batches[0].texts).not.toContain('something else');
    expect(batches[0].texts).not.toContain(topicEmbeddingText(A));
    expect(stats.textMismatch).toBe(1);
  });

  it('fewer than two topics with a text: nothing to compare, nothing embedded', async () => {
    const db = vectorDb([{ threadId: T(1), text: topicEmbeddingText(A) }]);
    const { embedder, batches } = recordingEmbedder();
    await refreshTopicVectors(deps(db.store, embedder), RUN, world([A]), () => embedder);
    expect(batches).toHaveLength(0);
    expect(db.reads).toHaveLength(1);
  });

  it('fail-soft: no embedder, a failing embedder, an unreadable read - the world comes back without new vectors, never a throw', async () => {
    const make = () => vectorDb([{ threadId: T(1), text: topicEmbeddingText(A) }, { threadId: T(2), text: topicEmbeddingText(B) }]);
    const none = await refreshTopicVectors(deps(make().store, null), RUN, world([A, B]), () => null);
    expect(none.stats.degraded).toBe('NO_EMBEDDER');
    const failing = fakeReadingEmbedder(768, { fail: () => true });
    const failed = await refreshTopicVectors(deps(make().store, failing), RUN, world([A, B]), () => failing);
    expect(failed.stats).toMatchObject({ degraded: 'EMBEDDER_FAILED', withVector: 0 });
    const broken: TopicVectorStore = { readTopicVectors: async () => { throw new Error('down'); }, recordTopicVector: async () => 'RECORDED' };
    const unreadable = await refreshTopicVectors(deps(broken, failing), RUN, world([{ ...A, embedding: vec(3) }, B]), () => failing);
    expect(unreadable.stats.degraded).toBe('READ_UNAVAILABLE');
    expect(unreadable.world.topics.map((t) => t.embedding)).toEqual([null, null]);
  });
});

describe('the accounting tag on the wire', () => {
  it('the OpenAI transport sends the purpose as ONE constant header, and nothing for any other caller', async () => {
    const seen: unknown[] = [];
    const client: OpenAIEmbeddingsClient = { embeddings: { create: async (body, options) => { seen.push(options.headers); return { data: body.input.map((_, index) => ({ index, embedding: vec(index) })) }; } } };
    const embedder = openAIReadingEmbedder(client, CONFIG);
    await embedder.embed(['a', 'b'], { timeoutMs: 1_000, purpose: 'stewardship-topic-v1' });
    await embedder.embed(['a'], { timeoutMs: 1_000 });
    await embedder.embed(['a'], { timeoutMs: 1_000, purpose: 'anything else' as never });
    expect(seen).toEqual([{ [EMBEDDING_PURPOSE_HEADER]: 'stewardship-topic-v1' }, undefined, undefined]);
  });
});

// ------------------------------------------------------------------------------------------------ inside the worker

const TRIGGER: StewardshipTrigger = { userId: USER, sessionId: SESSION_A, episodeId: EPISODE, consentEpoch: 4 };

function workerHarness(options: { mode?: ActivationMode; permitted?: boolean; epoch?: number; permit?: boolean; world?: StewardshipWorld | null } = {}) {
  const db = vectorDb([{ threadId: T(1), text: topicEmbeddingText(A) }, { threadId: T(2), text: topicEmbeddingText(B) }]);
  const { embedder, batches } = recordingEmbedder();
  const createEmbedder = jest.fn(() => embedder);
  const store = { readWorld: jest.fn(async () => (options.world === undefined ? world([A, B]) : options.world)), recordAct: jest.fn(async () => ({ outcome: 'APPLIED', reasonCode: null })) } satisfies StewardshipStore;
  const gate = {
    mode: jest.fn(async () => options.mode ?? 'ACTIVE'),
    begin: jest.fn(async () => ({ permitted: options.permitted ?? true, consentState: 'GRANTED_CURRENT' as const, epoch: options.epoch ?? 4 })),
    recordFailure: jest.fn(async () => null),
  } satisfies StewardshipGate;
  const permits: BackgroundPermitGate = { acquire: jest.fn(async () => (options.permit === false ? null : { waitedMs: 0, release: jest.fn().mockResolvedValue(undefined) })) };
  const steward = jest.fn(async () => ({ act: null }));
  const binding: StewardshipBinding = { provider: { steward }, providerName: 'OPENAI', providerModel: 'gpt-6-luna', promptVersion: 'isr-01-stewardship-v2', reasoningEffort: 'medium' };
  const judged: StewardshipWorld[] = [];
  const worker = new StewardshipWorker({ store, gate, permits, createBinding: () => binding,
    topicVectors: { store: db.store, configuration: CONFIG, timeoutMs: 5_000, createEmbedder }, observeWorld: (_t, w) => judged.push(w) });
  return { worker, db, batches, createEmbedder, judged };
}

describe('the worker computes topic vectors only when the run itself may ask a provider', () => {
  it.each([
    ['LEGACY', { mode: 'LEGACY' as const }, 'NOT_ACTIVE'],
    ['HELD', { mode: 'HELD' as const }, 'HELD'],
    ['consent not permitted', { permitted: false }, 'DISCARDED'],
    ['consent epoch moved', { epoch: 5 }, 'DISCARDED'],
    ['no background permit', { permit: false }, 'NO_PERMIT'],
    ['no world (the database refused the read)', { world: null }, 'NOTHING_TO_READ'],
  ])('%s: no vector read, no embedder built, nothing dispatched', async (_label, options, ran) => {
    const h = workerHarness(options);
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran });
    expect(h.createEmbedder).not.toHaveBeenCalled();
    expect(h.batches).toHaveLength(0);
    expect(h.db.reads).toHaveLength(0);
  });

  it('ACTIVE (and SHADOW): embeds the missing ones under the person\'s attribution, with the consent epoch, before the signals', async () => {
    for (const mode of ['ACTIVE', 'SHADOW'] as const) {
      const h = workerHarness({ mode });
      const result = await h.worker.run(TRIGGER);
      expect(result.ran).toBe('DONE');
      expect(h.batches).toHaveLength(1);
      expect(h.batches[0].payer).toBe(USER);
      expect(h.db.writes.every((w) => w.epoch === 4)).toBe(true);
      expect(result.topicVectors).toMatchObject({ missing: 2, requests: 1, withVector: 2 });
      expect(h.judged[0].topics.every((t) => t.embedding !== null)).toBe(true);
    }
  });

  it('the embedder is built once per worker and a second run embeds nothing', async () => {
    const h = workerHarness();
    await h.worker.run(TRIGGER);
    await h.worker.run({ ...TRIGGER, episodeId: 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee2' });
    expect(h.createEmbedder).toHaveBeenCalledTimes(1);
    expect(h.batches).toHaveLength(1);
  });

  it('an embedder that cannot be built (a production process) leaves the run going without vectors', async () => {
    const h = workerHarness();
    h.createEmbedder.mockImplementation(() => { throw new Error('qualification'); });
    const result = await h.worker.run(TRIGGER);
    expect(result).toMatchObject({ ran: 'DONE', topicVectors: { degraded: 'NO_EMBEDDER', withVector: 0 } });
  });
});
