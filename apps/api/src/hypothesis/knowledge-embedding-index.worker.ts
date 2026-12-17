import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { createReadingEmbedder, readReadingEmbeddingsSettings, type ReadingEmbedder, type ReadingEmbeddingsSettings } from '../model-router/embeddings/reading-embedder';
import { bindReadingEmbedderToConsent } from '../model-router/cognitive-provider-binding';
import { HypothesisServiceRoleApiService } from './hypothesis-service-role-api.service';
import { runKnowledgeEmbeddingIndexCycle, type KnowledgeEmbeddingIndexCycle, type UnifiedRetrievalRpc } from './unified-retrieval.service';

// INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.7 (migrations 0243 / 0251) - the KNOWLEDGE EMBEDDING INDEX WORKER, next to
// the Reading index worker of 0214 and built on the same embedder seam (behind the Model Router's embeddings adapter; the
// same model and configuration; no new provider, no direct SDK). Each cycle:
//   1. CLAIMS due work (server_claim_knowledge_index_work_v1): people whose retrieval responsibility is SHADOW or ACTIVE and
//      who have, now, an unbarred stage item (topic name, Memory item, Reading - never an episode digest before WP2.2) with no
//      vector of its current text. LEGACY (every person, by default) and HELD are never claimed: under HELD the writer stops
//      (DEC-10) and nothing is lost - the work is the difference between the person's items and their vectors.
//   2. per claimed person, asks THE CONSENT GATE (CognitionGateService.begin) - nothing is embedded for a person whose
//      analysis is not permitted now - and takes the epoch the work begins with;
//   3. runs one cycle (runKnowledgeEmbeddingIndexCycle): the work reader (never a barred item, never one resting on a
//      paused-period turn), ONE accounted embedding call per distinct text under the person's own attribution, and the
//      writer, which re-checks the mode, the fences, the paused lineage and the epoch IN ITS COMMITTING TRANSACTION: a
//      FORGET, a deletion, a pause or a withdrawal that lands while the call is in flight makes the late write refused;
//   4. releases the lease.
// Fail-soft: a person's failure leaves their items as work for the next cycle and never holds back another person; it is
// not recorded as the consumer responsibility's failure (an embedding outage must not hold interpretation). Off unless the
// Reading embedder is configured (READING_EMBEDDINGS=openai), the server channel is configured and the process is not under
// test; with every person LEGACY it claims nothing and calls no provider. Logs carry no id and no content.

export const KNOWLEDGE_EMBEDDING_INDEX_EMBEDDER = Symbol('KNOWLEDGE_EMBEDDING_INDEX_EMBEDDER');

/** People claimed per cycle (0251: 1..64) and the lease each holds while its cycle runs (0251: 30..3600 s). */
export const KNOWLEDGE_INDEX_CLAIM_LIMIT = 16;
export const KNOWLEDGE_INDEX_LEASE_SECONDS = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export interface KnowledgeIndexClaim {
  readonly user_id: string;
  readonly responsibility: string;
  readonly lease_id: string;
}

export interface KnowledgeIndexWorkerCycle {
  readonly claimed: number;
  /** Claimed people the gate did not permit now (nothing embedded for them). */
  readonly notPermitted: number;
  readonly failedPeople: number;
  /** Distinct texts sent to the embedder, over every claimed person. */
  readonly embeddedTexts: number;
  readonly outcomes: Readonly<Record<string, number>>;
}

export interface KnowledgeIndexGate {
  begin(userId: string): Promise<{ readonly permitted: boolean; readonly epoch: number | null }>;
}

/** One worker cycle, pure of Nest (exported for the specs). */
export async function runKnowledgeIndexWorkerCycle(api: UnifiedRetrievalRpc, gate: KnowledgeIndexGate, embedder: ReadingEmbedder, timeoutMs: number): Promise<KnowledgeIndexWorkerCycle> {
  const { model, dimensions } = embedder.configuration;
  const claims = await api.rpc<KnowledgeIndexClaim[]>('server_claim_knowledge_index_work_v1', {
    p_embedding_model: model, p_dimensions: dimensions, p_lease_seconds: KNOWLEDGE_INDEX_LEASE_SECONDS, p_limit: KNOWLEDGE_INDEX_CLAIM_LIMIT,
  });
  if (!Array.isArray(claims) || claims.length > KNOWLEDGE_INDEX_CLAIM_LIMIT
    || claims.some((c) => !UUID.test(String(c?.user_id)) || !UUID.test(String(c?.lease_id)) || typeof c?.responsibility !== 'string')) {
    throw new Error('KNOWLEDGE_INDEX_CLAIM_INTEGRITY');
  }
  let notPermitted = 0;
  let failedPeople = 0;
  let embeddedTexts = 0;
  const outcomes: Record<string, number> = {};
  for (const claim of claims) {
    try {
      // THE CONSENT GATE at work start (§4.2): fail-closed - unanswerable is not permitted.
      const permit = await gate.begin(claim.user_id);
      if (!permit.permitted || permit.epoch === null) { notPermitted += 1; continue; }
      const cycle: KnowledgeEmbeddingIndexCycle = await runKnowledgeEmbeddingIndexCycle(api, embedder,
        { userId: claim.user_id, responsibility: claim.responsibility, epoch: permit.epoch, timeoutMs });
      embeddedTexts += cycle.embeddedTexts;
      for (const [outcome, n] of Object.entries(cycle.outcomes)) outcomes[outcome] = (outcomes[outcome] ?? 0) + n;
    } catch {
      failedPeople += 1;
    } finally {
      await api.rpc<boolean>('server_release_knowledge_index_lease_v1', { p_user_id: claim.user_id, p_lease_id: claim.lease_id }).catch(() => undefined);
    }
  }
  return { claimed: claims.length, notPermitted, failedPeople, embeddedTexts, outcomes };
}

@Injectable()
export class KnowledgeEmbeddingIndexWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('KnowledgeEmbeddingIndex');
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private stopped = false;
  private readonly settings: ReadingEmbeddingsSettings | null;
  private embedder: ReadingEmbedder | null;

  constructor(
    private readonly serviceApi: HypothesisServiceRoleApiService,
    private readonly gate: CognitionGateService,
    @Optional() @Inject(KNOWLEDGE_EMBEDDING_INDEX_EMBEDDER) injected?: ReadingEmbedder | null,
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

  async runOnce(): Promise<KnowledgeIndexWorkerCycle | null> {
    if (this.running || this.stopped || this.embedder === null || this.settings === null) return null;
    this.running = true;
    try {
      const cycle = await runKnowledgeIndexWorkerCycle(this.serviceApi, this.gate, this.embedder, this.settings.indexTimeoutMs);
      if (cycle.failedPeople > 0) this.logger.warn(`knowledge index: ${cycle.failedPeople} claimed person(s) left as work for the next cycle`);
      return cycle;
    } catch {
      this.logger.warn('knowledge index cycle unavailable');
      return null;
    } finally {
      this.running = false;
    }
  }
}
