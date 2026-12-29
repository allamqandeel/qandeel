import { Inject, Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { createReadingEmbedder, MAX_READING_EMBEDDING_BATCH, readReadingEmbeddingsSettings, type ReadingEmbedder, type ReadingEmbeddingsSettings } from '../model-router/embeddings/reading-embedder';
import { bindReadingEmbedderToConsent } from '../model-router/cognitive-provider-binding';
import { HypothesisServiceRoleApiService } from './hypothesis-service-role-api.service';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214) - the Reading embedding index. Each cycle reads at most one batch of
// work (current Readings with no vector of the configured model and dimensions, newest first, with their exact embedding
// text and its hash), embeds each person's texts in ONE accounted call under that person's own attribution (the payer of
// an index call is the owner of the Readings it embeds), and records the vectors through the server writer, which
// recomputes every hash: a vector can only ever describe the text it was made of, an unchanged Reading is never embedded
// twice (it is no longer work), and nothing is written for another person.
//
// Off unless READING_EMBEDDINGS=openai, the server channel is configured and the process is not under test. A failure is
// fail-soft: the batch is left as work for the next cycle (the meaning door simply does not know those Readings yet),
// and the lexical doors are unaffected.

export interface ReadingEmbeddingWorkItem {
  readonly user_id: string;
  readonly hypothesis_id: string;
  readonly embedding_text: string;
  readonly content_sha256: string;
  /** The person's permission number as this was read (0317). */
  readonly knowledge_epoch: number | string;
}

export interface ReadingEmbeddingIndexRpc {
  rpc<T>(name: string, body: Record<string, unknown>): Promise<T>;
}

export const READING_EMBEDDING_INDEX_EMBEDDER = Symbol('READING_EMBEDDING_INDEX_EMBEDDER');

export interface ReadingEmbeddingIndexCycle {
  readonly read: number;
  readonly recorded: number;
  readonly failedPeople: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const SHA = /^[0-9a-f]{64}$/u;

/** One cycle, pure of Nest: read, embed per person under that person's attribution, record. Exported for the specs. */
export async function runReadingEmbeddingIndexCycle(api: ReadingEmbeddingIndexRpc, embedder: ReadingEmbedder, timeoutMs: number): Promise<ReadingEmbeddingIndexCycle> {
  const { model, dimensions } = embedder.configuration;
  const work = await api.rpc<ReadingEmbeddingWorkItem[]>('server_read_reading_embedding_work_v2', {
    p_embedding_model: model, p_dimensions: dimensions, p_limit: MAX_READING_EMBEDDING_BATCH,
  });
  if (!Array.isArray(work) || work.length > MAX_READING_EMBEDDING_BATCH || work.some((item) => !UUID.test(String(item?.user_id)) || !UUID.test(String(item?.hypothesis_id))
    || !Number.isSafeInteger(Number(item?.knowledge_epoch)) || Number(item.knowledge_epoch) < 1 || typeof item?.embedding_text !== 'string' || item.embedding_text.trim().length === 0 || !SHA.test(String(item?.content_sha256)))) {
    throw new Error('READING_EMBEDDING_WORK_INTEGRITY');
  }
  const byPerson = new Map<string, ReadingEmbeddingWorkItem[]>();
  for (const item of work) byPerson.set(item.user_id, [...(byPerson.get(item.user_id) ?? []), item]);
  let recorded = 0;
  let failedPeople = 0;
  for (const [userId, items] of byPerson) {
    try {
      const vectors = await runWithAiUsageAttribution({ userId, knowledgeEpoch: Number(items[0]!.knowledge_epoch) }, () => embedder.embed(items.map((item) => item.embedding_text), { timeoutMs }));
      const written = await api.rpc<number>('server_record_reading_embeddings_v1', {
        p_user_id: userId, p_embedding_model: model, p_dimensions: dimensions,
        p_entries: items.map((item, i) => ({ hypothesisId: item.hypothesis_id, contentSha256: item.content_sha256, embedding: vectors[i] })),
      });
      if (!Number.isSafeInteger(written) || written < 0 || written > items.length) throw new Error('READING_EMBEDDING_RECORD_INTEGRITY');
      recorded += written;
    } catch {
      // The person's items stay work; another person's batch is never held back by this one.
      failedPeople += 1;
    }
  }
  return { read: work.length, recorded, failedPeople };
}

@Injectable()
export class ReadingEmbeddingIndexWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private stopped = false;
  private readonly settings: ReadingEmbeddingsSettings | null;
  private embedder: ReadingEmbedder | null;

  constructor(
    private readonly serviceApi: HypothesisServiceRoleApiService,
    @Optional() @Inject(READING_EMBEDDING_INDEX_EMBEDDER) injected?: ReadingEmbedder | null,
  ) {
    this.settings = readReadingEmbeddingsSettings(process.env);
    this.embedder = injected ?? null;
  }

  get enabled(): boolean {
    return this.settings !== null && !!process.env.SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NODE_ENV !== 'test';
  }

  onModuleInit(): void {
    if (!this.enabled || this.stopped || this.settings === null) return;
    // ISR-01 (B-3 / DEC-18): the index embeds a person's knowledge - bound to the provider their consent in force names.
    this.embedder ??= bindReadingEmbedderToConsent(createReadingEmbedder(this.settings, process.env, productionAiProviderCallAccounting()));
    this.timer = setInterval(() => void this.runOnce(), this.settings.indexIntervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async runOnce(): Promise<ReadingEmbeddingIndexCycle | null> {
    if (this.running || this.stopped || this.embedder === null || this.settings === null) return null;
    this.running = true;
    try {
      return await runReadingEmbeddingIndexCycle(this.serviceApi, this.embedder, this.settings.indexTimeoutMs);
    } catch {
      return null;
    } finally {
      this.running = false;
    }
  }
}
