// ISR-01 ARC 1 Stage 3 (F-2, migration 0284) - TOPIC VECTORS for knowledge stewardship.
//
// The Product Owner's decision (2026-12-20): topic-level embeddings of the grounded topic names and descriptions, through
// the EXISTING embedding infrastructure (the Reading embedder seam behind the Model Router's embeddings adapter: OpenAI
// text-embedding-3-small at the one approved 768 dimensions, the accounted transport, the consent-bound provider binding),
// merged into the stewardship world read, re-embedded only when the text changed, never on a conversation turn.
//
// THE TEXT (TOPIC text format 1) is the topic's name and gist EXACTLY as the world read released them, joined by one line
// feed, an absent part left out (`topicEmbeddingText`). 0284 computes the same text in the database from the same sources;
// a vector is used only when the database's digest of the topic's current text equals the digest of the world's text, so a
// stale vector (made of an older name or gist) is never used, and a disagreement is never embedded.
//
// ONE STEP PER RUN (`refreshTopicVectors`), called by the stewardship worker inside its own run - after the mode (SHADOW /
// ACTIVE: LEGACY and HELD never get here), the consent fence (the run's epoch) and the background permit, and before the
// signals - so the embedder is asked ONLY when the run itself may ask a provider:
//   1. the read (0284 server_read_stewardship_topic_vectors_v1): for the world's topics, their current digest, their vector
//      state (CURRENT / STALE / MISSING) and the CURRENT vector itself;
//   2. the work: the topics whose vector is MISSING or STALE and whose digests agree. A digest some vector of the person
//      already has is REUSED by the writer with no provider call; the rest are embedded, one text per distinct digest, in
//      batches of at most 64 (one request for a world of up to 64 such topics), under the run's attribution scope and with
//      the stewardship purpose tag (its cost is told apart from every other embedding's);
//   3. each vector offered to the fenced writer (0284 server_record_stewardship_topic_vector_v1: mode, consent, the bar,
//      the epoch, the digest re-checked in its transaction), then the read again: only what the database holds is used.
// Fail-soft: an unavailable embedder or a failed call leaves the topics without a vector for this run (the lexical rule still
// applies) and never fails the run. Fewer than two topics with a text: nothing is embedded (no pair to compare).
// Nothing here logs; the statistics are counts.

import { createHash } from 'node:crypto';
import type { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import { bindReadingEmbedderToConsent } from '../../model-router/cognitive-provider-binding';
import {
  createReadingEmbedder, DEFAULT_READING_EMBEDDING_DIMENSIONS, MAX_READING_EMBEDDING_BATCH, readReadingEmbeddingsSettings, type EmbeddingPurpose,
  type ReadingEmbedder, type ReadingEmbeddingConfiguration,
} from '../../model-router/embeddings/reading-embedder';
import { OPENAI_EMBEDDING_MODEL } from '../../model-router/providers/openai/openai-client';
import type { StewardshipWorld } from './stewardship.types';

/** The cost tag of these requests (one constant header; see reading-embedder.ts `EMBEDDING_PURPOSES`). */
export const STEWARDSHIP_TOPIC_EMBEDDING_PURPOSE: EmbeddingPurpose = 'stewardship-topic-v1';
/** The world read's bound (0281: 200 topics) is the read's bound (0284). */
export const MAX_TOPIC_VECTOR_READ = 200;

export type TopicVectorState = 'CURRENT' | 'STALE' | 'MISSING';

/** One row of 0284's read. Ids, a digest and a vector: no text. */
export interface TopicVectorRow {
  readonly threadId: string;
  /** The digest of the topic's current text (format 1); null: it has no text. */
  readonly contentSha256: string | null;
  readonly state: TopicVectorState;
  /** Only when CURRENT. */
  readonly embedding: readonly number[] | null;
  /** A vector of that digest already exists for the person (the writer reuses it: no provider call). */
  readonly vectorKnown: boolean;
}

/** What the step needs of the database (the stewardship repository implements it). */
export interface TopicVectorStore {
  readTopicVectors(userId: string, threadIds: readonly string[], configuration: ReadingEmbeddingConfiguration): Promise<TopicVectorRow[] | null>;
  recordTopicVector(userId: string, epoch: number, threadId: string, configuration: ReadingEmbeddingConfiguration, contentSha256: string,
    embedding: readonly number[] | null): Promise<string>;
}

/** The worker's topic-vector dependency. */
export interface StewardshipTopicVectorDeps {
  readonly store: TopicVectorStore;
  readonly configuration: ReadingEmbeddingConfiguration;
  /** Lazy: the embedder is built on the first run that needs one; null = none configured (vectors are read, never computed). */
  readonly createEmbedder: () => ReadingEmbedder | null;
  readonly timeoutMs: number;
}

/** What one step did. Content-free. */
export interface TopicVectorStats {
  /** Topics of the world with a text. */
  readonly topics: number;
  readonly current: number;
  readonly missing: number;
  readonly stale: number;
  /** The database's digest of the topic's text differed from the world's (never embedded). */
  readonly textMismatch: number;
  /** Not released by the read (not in force, barred) or no text. */
  readonly notReleased: number;
  /** Distinct texts sent to the embedder, and the requests that carried them. */
  readonly embeddedTexts: number;
  readonly requests: number;
  /** The writer's outcomes (RECORDED, REPLACED, REUSED, DUPLICATE, NEEDS_VECTOR, STALE, DISCARDED_*, ...). */
  readonly outcomes: Readonly<Record<string, number>>;
  /** NO_EMBEDDER | EMBEDDER_FAILED | READ_UNAVAILABLE | WRITE_FAILED | null. */
  readonly degraded: string | null;
  /** Topics that carry a vector after the step. */
  readonly withVector: number;
}

const SHA = /^[0-9a-f]{64}$/u;

/** TOPIC text format 1: the name and the gist as the world released them, one line feed, an absent or empty part left out. */
export function topicEmbeddingText(topic: { readonly name: string | null; readonly gist: string | null }): string | null {
  const parts = [topic.name, topic.gist].filter((part): part is string => typeof part === 'string' && part.length > 0);
  return parts.length === 0 ? null : parts.join('\n');
}

export const sha256Hex = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

/** The world with each topic's vector set from the read: only a CURRENT vector whose digest is the world's text's. */
export function attachTopicVectors(world: StewardshipWorld, rows: readonly TopicVectorRow[], dimensions: number): StewardshipWorld {
  const byId = new Map(rows.map((row) => [row.threadId, row]));
  return {
    ...world,
    topics: world.topics.map((topic) => {
      const text = topicEmbeddingText(topic);
      const row = byId.get(topic.threadId);
      const usable = text !== null && row !== undefined && row.state === 'CURRENT' && row.contentSha256 === sha256Hex(text)
        && row.embedding !== null && row.embedding.length === dimensions;
      return { ...topic, embedding: usable ? row.embedding : null };
    }),
  };
}

export interface TopicVectorRun {
  readonly userId: string;
  readonly epoch: number;
}

/**
 * ONE refresh for one run: read, embed what is missing or stale, write, read again, attach. Never throws (fail-soft).
 * `embedder` is asked only for texts no vector of the person already has. The caller holds the run's permissions.
 */
export async function refreshTopicVectors(deps: StewardshipTopicVectorDeps, run: TopicVectorRun, world: StewardshipWorld,
  embedderOf: () => ReadingEmbedder | null): Promise<{ world: StewardshipWorld; stats: TopicVectorStats }> {
  const { configuration } = deps;
  const texts = new Map<string, string>();
  for (const topic of world.topics) { const text = topicEmbeddingText(topic); if (text !== null) texts.set(topic.threadId, text); }
  const ids = world.topics.map((topic) => topic.threadId).slice(0, MAX_TOPIC_VECTOR_READ);
  const outcomes: Record<string, number> = {};
  let degraded: string | null = null;
  let embeddedTexts = 0;
  let requests = 0;
  const stats = (rows: readonly TopicVectorRow[], attached: StewardshipWorld): TopicVectorStats => {
    const byId = new Map(rows.map((row) => [row.threadId, row]));
    let current = 0; let missing = 0; let stale = 0; let mismatch = 0; let notReleased = 0;
    for (const [threadId, text] of texts) {
      const row = byId.get(threadId);
      if (row === undefined || row.contentSha256 === null) { notReleased += 1; continue; }
      if (row.contentSha256 !== sha256Hex(text)) { mismatch += 1; continue; }
      if (row.state === 'CURRENT') current += 1; else if (row.state === 'STALE') stale += 1; else missing += 1;
    }
    return { topics: texts.size, current, missing, stale, textMismatch: mismatch, notReleased, embeddedTexts, requests, outcomes, degraded,
      withVector: attached.topics.filter((topic) => topic.embedding !== null).length };
  };
  const read = async (): Promise<TopicVectorRow[] | null> => {
    try { return ids.length === 0 ? [] : await deps.store.readTopicVectors(run.userId, ids, configuration); } catch { return null; }
  };

  const before = await read();
  if (before === null) {
    degraded = 'READ_UNAVAILABLE';
    const bare = attachTopicVectors(world, [], configuration.dimensions);
    return { world: bare, stats: stats([], bare) };
  }
  // The work: MISSING or STALE topics whose text the database and the world agree on.
  const work: { threadId: string; sha: string; text: string; known: boolean }[] = [];
  for (const row of before) {
    const text = texts.get(row.threadId);
    if (text === undefined || row.contentSha256 === null || !SHA.test(row.contentSha256) || row.contentSha256 !== sha256Hex(text)) continue;
    if (row.state !== 'CURRENT') work.push({ threadId: row.threadId, sha: row.contentSha256, text, known: row.vectorKnown });
  }
  // A pair is needed for any comparison: with fewer than two topics with a text, nothing is embedded.
  if (work.length === 0 || texts.size < 2) {
    const attached = attachTopicVectors(world, before, configuration.dimensions);
    return { world: attached, stats: stats(before, attached) };
  }

  const vectors = new Map<string, readonly number[]>();
  const toEmbed = new Map<string, string>();
  for (const item of work) if (!item.known && !toEmbed.has(item.sha)) toEmbed.set(item.sha, item.text);
  if (toEmbed.size > 0) {
    let embedder: ReadingEmbedder | null = null;
    try { embedder = embedderOf(); } catch { embedder = null; }
    if (embedder === null) degraded = 'NO_EMBEDDER';
    else {
      const digests = [...toEmbed.keys()];
      try {
        for (let at = 0; at < digests.length; at += MAX_READING_EMBEDDING_BATCH) {
          const batch = digests.slice(at, at + MAX_READING_EMBEDDING_BATCH);
          requests += 1;
          embeddedTexts += batch.length;
          const made = await embedder.embed(batch.map((digest) => toEmbed.get(digest) as string),
            { timeoutMs: deps.timeoutMs, purpose: STEWARDSHIP_TOPIC_EMBEDDING_PURPOSE });
          if (!Array.isArray(made) || made.length !== batch.length) throw new Error('TOPIC_EMBEDDING_PROVIDER_SHAPE');
          batch.forEach((digest, index) => vectors.set(digest, made[index]));
        }
      } catch {
        degraded = 'EMBEDDER_FAILED';
      }
    }
  }
  for (const item of work) {
    const vector = vectors.get(item.sha) ?? null;
    // Neither a reusable vector nor a fresh one: nothing to offer (the writer would answer NEEDS_VECTOR).
    if (vector === null && !item.known) continue;
    try {
      const outcome = await deps.store.recordTopicVector(run.userId, run.epoch, item.threadId, configuration, item.sha, vector);
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    } catch {
      outcomes.WRITE_FAILED = (outcomes.WRITE_FAILED ?? 0) + 1;
      degraded ??= 'WRITE_FAILED';
    }
  }
  // Only what the database now holds (fenced, current) is used.
  const after = await read();
  const rows = after ?? before;
  if (after === null) degraded ??= 'READ_UNAVAILABLE';
  const attached = attachTopicVectors(world, rows, configuration.dimensions);
  return { world: attached, stats: stats(before, attached) };
}

/**
 * The production composition: the Reading embedder seam (READING_EMBEDDINGS=openai; off by default, so no embedder and no
 * provider call), its own qualification gate (a production process refuses it), the accounted transport and the binding to
 * the provider the person's consent in force names. Read without any provider key; the embedder is built on first need.
 */
export function stewardshipTopicVectorDeps(store: TopicVectorStore, environment: NodeJS.ProcessEnv, accounting: AiProviderCallAccounting): StewardshipTopicVectorDeps {
  const settings = readReadingEmbeddingsSettings(environment);
  return {
    store,
    configuration: settings?.configuration ?? { model: OPENAI_EMBEDDING_MODEL, dimensions: DEFAULT_READING_EMBEDDING_DIMENSIONS },
    timeoutMs: settings?.indexTimeoutMs ?? 15_000,
    createEmbedder: () => (settings === null ? null : bindReadingEmbedderToConsent(createReadingEmbedder(settings, environment, accounting))),
  };
}
