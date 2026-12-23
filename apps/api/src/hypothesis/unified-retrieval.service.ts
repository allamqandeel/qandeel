import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy, Optional } from '@nestjs/common';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { MAX_RETRIEVAL_QUERY_TERMS, memoryQueryTerms } from '../memory/memory-retrieval-terms';
import { personCachePurge } from '../cognition/person-cache-purge';
import type { ReadingEmbedder } from '../model-router/embeddings/reading-embedder';
import { HypothesisServiceRoleApiService } from './hypothesis-service-role-api.service';
import { READING_QUERY_EMBEDDING, type ReadingQueryEmbedding, type ReadingQueryOutcome } from './reading-query-embedding';

// INTEL-SEMANTIC-REVIEW-01, ARC 1, WP1.7 (migration 0243) - UNIFIED RETRIEVAL, the first INERT slice. One service: words,
// meaning, structure, time; staged; relevance-cut; consumer-sized; explained; one query vector shared within a turn. It
// returns CANDIDATES ONLY (ids, kinds and the explanation of each hit - never content): embeddings find candidates, they
// never create, bind, merge or split anything (PO-2, CA-02). The database decides (server_unified_retrieval_v1): the
// person's mode for the consumer's responsibility (LEGACY / HELD answer nothing), the read fence, the relevance cut.
//
// ISR-01 WP1.7 completed (migration 0251): the ONE consumer is the reply's Reading context (HypothesisReasoningContextService):
// under ACTIVE for the person's retrieval responsibility it reads get_my_unified_reading_context_v1 - this engine - INSTEAD of
// v5; under SHADOW it reads v5 and this service runs the same search beside it for a content-free comparison record only;
// under LEGACY and HELD nothing here is called but the mode read. The Memory retriever is unchanged. The query vector comes
// from the SAME seam and configuration as the Reading meaning door (READING_QUERY_EMBEDDING: text-embedding-3-small at 768,
// off unless READING_EMBEDDINGS=openai), and the turn's ONE vector is passed in by the consumer (never embedded twice).
// The knowledge index is filled by KnowledgeEmbeddingIndexWorker (runKnowledgeEmbeddingIndexCycle below).

export type KnowledgeItemKind = 'TOPIC_NAME_GIST' | 'MEMORY_ITEM' | 'EPISODE_DIGEST' | 'READING';
export type RetrievalStage = 'WORDS' | 'MEANING' | 'STRUCTURE' | 'TIME';
const KINDS: ReadonlySet<string> = new Set(['TOPIC_NAME_GIST', 'MEMORY_ITEM', 'EPISODE_DIGEST', 'READING']);
/** ISR-01 (0251): the kinds stage 1 indexes - topic name, Memory item, Reading; the episode digest is stage 2's (WP2.2). */
export const STAGE_INDEX_KINDS: ReadonlySet<string> = new Set(['TOPIC_NAME_GIST', 'MEMORY_ITEM', 'READING']);
export const ACTIVATION_MODE_NAMES: ReadonlySet<string> = new Set(['LEGACY', 'SHADOW', 'ACTIVE', 'HELD']);
/** The reply's retrieval mode (0251 server_reply_retrieval_mode_v1); UNAVAILABLE when unreadable - never ACTIVE then. */
export type ReplyRetrievalMode = 'LEGACY' | 'SHADOW' | 'ACTIVE' | 'HELD' | 'UNAVAILABLE';
const STAGES: ReadonlySet<string> = new Set(['WORDS', 'MEANING', 'STRUCTURE', 'TIME']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const SHA = /^[0-9a-f]{64}$/u;

/** The consumer's limit (0243: 1..32, no default - every consumer states its own size). */
export const MAX_UNIFIED_RETRIEVAL_LIMIT = 32;
/** The per-turn memo: the contract's in-process cache bound (§4.6 step 6: keyed by person, purged on deletion, ≤ 10 min). */
export const UNIFIED_RETRIEVAL_MEMO_TTL_MS = 10 * 60_000;
const MEMO_MAX_ENTRIES = 256;
/** One index batch, equal to the work reader's bound (0243 server_read_knowledge_embedding_work_v1). */
export const MAX_KNOWLEDGE_EMBEDDING_BATCH = 64;

export interface UnifiedRetrievalRequest {
  readonly userId: string;
  /**
   * The turn the search serves: within it, its query vector is computed once and shared. Required whenever the search
   * computes the query itself; a consumer that hands over the turn's outcome (`query`, below) needs none.
   */
  readonly turnId?: string;
  /** The consumer's responsibility (contract §9.3): the database answers only under SHADOW / ACTIVE for it. */
  readonly responsibility: string;
  /** The turn's own words (the query). */
  readonly text: string;
  readonly limit: number;
  readonly kinds?: readonly KnowledgeItemKind[];
  readonly anchorThreadId?: string | null;
  readonly anchorSessionId?: string | null;
  readonly since?: Date | null;
  /** ISR-01 (0251): the turn's ONE query outcome, already computed by the consumer: used as given, nothing is embedded. */
  readonly query?: ReadingQueryOutcome | null;
  /** ISR-01 Stage 4 (D2): a consumer that SUPPLIES what it finds takes only what the database answered under ACTIVE. */
  readonly activeOnly?: boolean;
}

export interface UnifiedRetrievalCandidate {
  readonly kind: KnowledgeItemKind;
  readonly itemId: string;
  readonly rank: number;
  /** The explanation: which stages matched, and their evidence. */
  readonly stages: readonly RetrievalStage[];
  readonly wordHits: number;
  readonly similarity: number | null;
  readonly meaningRank: number | null;
  readonly meaningMargin: number | null;
  readonly meaningBar: number | null;
  readonly meaningOffered: boolean;
  readonly structureMatch: boolean;
  readonly timeMatch: boolean;
  readonly itemAt: string;
}

export interface UnifiedRetrievalResult {
  /** ANSWERED: the database answered (possibly nothing: LEGACY / HELD, a barred or withdrawn person). UNAVAILABLE: fail-closed. */
  readonly state: 'ANSWERED' | 'UNAVAILABLE' | 'INVALID';
  /** How the meaning stage was fed (the query vector's outcome, shared within the turn). */
  readonly query: ReadingQueryOutcome['state'] | 'NO_EMBEDDER';
  readonly candidates: readonly UnifiedRetrievalCandidate[];
}

interface Row {
  item_kind: string; item_id: string; rank: number; stages: string[]; word_hits: number; similarity: number | string | null;
  meaning_rank: number | null; meaning_margin: number | string | null; meaning_bar: number | string | null; meaning_offered: boolean;
  structure_match: boolean; time_match: boolean; item_at: string; mode: string;
}
const num = (value: number | string | null): number | null => (value === null || value === undefined ? null : Number(value));
const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

export interface UnifiedRetrievalRpc {
  rpc<T>(name: string, body: Record<string, unknown>): Promise<T>;
}

@Injectable()
export class UnifiedRetrievalService implements OnModuleDestroy {
  private readonly logger = new Logger('UnifiedRetrieval');
  private readonly memo = new Map<string, { readonly expiresAt: number; readonly textSha: string; readonly outcome: Promise<ReadingQueryOutcome> }>();

  private readonly unregisterPurge: () => void;

  constructor(
    @Inject(HypothesisServiceRoleApiService) private readonly serverApi: UnifiedRetrievalRpc,
    @Optional() @Inject(READING_QUERY_EMBEDDING) private readonly queryEmbedding: ReadingQueryEmbedding | null = null,
  ) {
    // ISR-01 §4.6 step 6: the person's command purges the memo at once (cognition/person-cache-purge.ts).
    this.unregisterPurge = personCachePurge.register((userId) => this.purgePerson(userId));
  }

  onModuleDestroy(): void {
    this.unregisterPurge();
  }

  /** The clock of the memo's bound (replaced only by the specs). */
  now: () => number = Date.now;

  /**
   * The turn's query vector, computed ONCE per (person, turn, text) and shared by every search of that turn. Keyed by the
   * person, bounded in size and in time (10 minutes), purged by purgePerson on a deletion or consent event.
   */
  queryFor(userId: string, turnId: string, text: string): Promise<ReadingQueryOutcome> | null {
    if (this.queryEmbedding === null) return null;
    const key = `${userId}:${turnId}`;
    const textSha = sha256(text);
    const at = this.now();
    const held = this.memo.get(key);
    if (held !== undefined && held.expiresAt > at && held.textSha === textSha) return held.outcome;
    for (const [k, v] of this.memo) if (v.expiresAt <= at) this.memo.delete(k);
    while (this.memo.size >= MEMO_MAX_ENTRIES) this.memo.delete(this.memo.keys().next().value as string);
    const outcome = this.queryEmbedding.embedQuery(text);
    this.memo.set(key, { expiresAt: at + UNIFIED_RETRIEVAL_MEMO_TTL_MS, textSha, outcome });
    return outcome;
  }

  /** §4.6 step 6: every memoised query vector of the person is dropped at once. */
  purgePerson(userId: string): void {
    for (const key of [...this.memo.keys()]) if (key.startsWith(`${userId}:`)) this.memo.delete(key);
  }

  async search(request: UnifiedRetrievalRequest): Promise<UnifiedRetrievalResult> {
    const kinds = request.kinds ?? null;
    if (!UUID.test(request.userId) || (request.turnId === undefined ? request.query === undefined : !UUID.test(request.turnId)) || typeof request.responsibility !== 'string' || request.responsibility.length === 0
      || !Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > MAX_UNIFIED_RETRIEVAL_LIMIT
      || (kinds !== null && (kinds.length === 0 || kinds.some((k) => !KINDS.has(k))))
      || (request.anchorThreadId != null && !UUID.test(request.anchorThreadId))
      || (request.anchorSessionId != null && !UUID.test(request.anchorSessionId))) {
      return { state: 'INVALID', query: 'NO_QUERY', candidates: [] };
    }
    const terms = memoryQueryTerms(request.text).slice(0, MAX_RETRIEVAL_QUERY_TERMS);
    const pending = request.query !== undefined ? Promise.resolve(request.query) : this.queryFor(request.userId, request.turnId as string, request.text);
    const outcome: ReadingQueryOutcome | null = pending === null ? null : await pending;
    const query = outcome?.state === 'QUERIED' ? outcome.query : null;
    try {
      const rows = await this.serverApi.rpc<Row[]>('server_unified_retrieval_v1', {
        p_user_id: request.userId,
        p_responsibility: request.responsibility,
        p_terms: terms,
        p_query_embedding: query?.embedding ?? null,
        p_embedding_model: query?.model ?? null,
        p_dimensions: query?.dimensions ?? null,
        p_kinds: kinds,
        p_anchor_thread_id: request.anchorThreadId ?? null,
        p_anchor_session_id: request.anchorSessionId ?? null,
        p_since: request.since ? request.since.toISOString() : null,
        p_limit: request.limit,
      });
      const candidates = (Array.isArray(rows) ? rows : [])
        .filter((r) => (r.mode === 'ACTIVE' || (r.mode === 'SHADOW' && request.activeOnly !== true)) && KINDS.has(r.item_kind) && UUID.test(r.item_id)
          && (kinds === null || kinds.includes(r.item_kind as KnowledgeItemKind)) && Array.isArray(r.stages) && r.stages.every((s) => STAGES.has(s)))
        .slice(0, request.limit)
        .map((r) => ({
          kind: r.item_kind as KnowledgeItemKind, itemId: r.item_id, rank: Number(r.rank), stages: r.stages as RetrievalStage[],
          wordHits: Number(r.word_hits), similarity: num(r.similarity), meaningRank: r.meaning_rank === null ? null : Number(r.meaning_rank),
          meaningMargin: num(r.meaning_margin), meaningBar: num(r.meaning_bar), meaningOffered: r.meaning_offered === true,
          structureMatch: r.structure_match === true, timeMatch: r.time_match === true, itemAt: r.item_at,
        }));
      return { state: 'ANSWERED', query: outcome?.state ?? 'NO_EMBEDDER', candidates };
    } catch {
      this.logger.warn('unified retrieval unavailable: no candidates are supplied');
      return { state: 'UNAVAILABLE', query: outcome?.state ?? 'NO_EMBEDDER', candidates: [] };
    }
  }

  /**
   * ISR-01 (0251): the person's mode for the reply's retrieval (the database names the responsibility, one place). Only
   * ACTIVE switches the reply to the unified read; an unreadable mode is UNAVAILABLE, and the present read is kept.
   */
  async replyRetrievalMode(userId: string): Promise<ReplyRetrievalMode> {
    if (!UUID.test(userId)) return 'UNAVAILABLE';
    try {
      const rows = await this.serverApi.rpc<{ responsibility: string; mode: string }[]>('server_reply_retrieval_mode_v1', { p_user_id: userId });
      const mode = Array.isArray(rows) ? rows[0]?.mode : undefined;
      return typeof mode === 'string' && ACTIVATION_MODE_NAMES.has(mode) ? (mode as ReplyRetrievalMode) : 'UNAVAILABLE';
    } catch {
      return 'UNAVAILABLE';
    }
  }

  /**
   * ISR-01 (0251) SHADOW (§9.3: "the new path records decision records only; readers as LEGACY"): the unified search the
   * reply WOULD read under ACTIVE (the same engine and arguments as get_my_unified_reading_context_v1: Readings, the
   * conversation as the anchor, the turn's one query) is run beside the present read and recorded as ONE content-free
   * decision record (ids and codes: the unified candidates, how many the present read shared). Nothing is supplied from it.
   * Never throws; never awaited on the reply path.
   */
  async recordReplyShadow(userId: string, sessionId: string, text: string, query: ReadingQueryOutcome | null, presentIds: readonly string[]): Promise<void> {
    try {
      const mode = await this.replyRetrievalMode(userId);
      if (mode !== 'SHADOW') return;
      const result = await this.search({ userId, turnId: randomUUID(), responsibility: REPLY_RETRIEVAL_RESPONSIBILITY, text, kinds: ['READING'],
        anchorSessionId: sessionId, limit: MAX_UNIFIED_RETRIEVAL_LIMIT, query });
      if (result.state !== 'ANSWERED') return;
      const present = new Set(presentIds);
      const ids = result.candidates.map((c) => c.itemId);
      const shared = ids.filter((id) => present.has(id)).length;
      await this.serverApi.rpc<string>('server_record_cognitive_decision_v1', { p_user_id: userId, p_record: {
        responsibility: REPLY_RETRIEVAL_RESPONSIBILITY, mode: 'SHADOW', decisionKind: 'REPLY_READING_RETRIEVAL', outcome: 'SHADOW_ONLY',
        reasonCode: `SHARED_${shared}_OF_${ids.length}_PRESENT_${Math.min(present.size, 999)}`, subjectIds: ids, sessionId,
      } });
    } catch {
      this.logger.warn('unified retrieval shadow comparison not recorded');
    }
  }

  /**
   * ISR-01 DEC-16 (0259) ACTIVE: the reply read the unified retrieval - ONE content-free decision record of what it supplied
   * (the ids, in order; codes only). Never throws; never awaited on the reply path.
   */
  async recordReplyActive(userId: string, sessionId: string, suppliedIds: readonly string[]): Promise<void> {
    try {
      await this.serverApi.rpc<string>('server_record_cognitive_decision_v1', { p_user_id: userId, p_record: {
        responsibility: REPLY_RETRIEVAL_RESPONSIBILITY, mode: 'ACTIVE', decisionKind: 'REPLY_READING_RETRIEVAL', outcome: 'APPLIED',
        subjectIds: suppliedIds.slice(0, MAX_UNIFIED_RETRIEVAL_LIMIT), sessionId,
      } });
    } catch {
      this.logger.warn('unified retrieval decision not recorded');
    }
  }

  /**
   * ISR-01 DEC-16 (0259) ACTIVE: the unified read failed - recorded as RETRIEVAL's failure with NO subject (a read is never
   * re-done later: nothing is owed), so repeated failures put RETRIEVAL in HELD by the automatic hold (0241) and the reply
   * reads the present path. Never throws; never awaited on the reply path.
   */
  async recordReplyFailure(userId: string, sessionId: string): Promise<void> {
    try {
      await this.serverApi.rpc('server_record_cognitive_failure_v1', { p_user_id: userId, p_record: {
        responsibility: REPLY_RETRIEVAL_RESPONSIBILITY, mode: 'ACTIVE', decisionKind: 'REPLY_READING_RETRIEVAL', reasonCode: 'RETRIEVAL_UNAVAILABLE',
        subjectIds: [], sessionId,
      } });
    } catch {
      this.logger.warn('unified retrieval failure not recorded');
    }
  }
}

/**
 * ISR-01 (0251): the responsibility the reply's retrieval and the knowledge index act for - the database's
 * cognition_private.reply_retrieval_responsibility_v1(), mirrored for the shadow search's own mode check (the database
 * re-checks it; a mismatch would answer nothing, never something else). DEC-16 (0259): RETRIEVAL, its own responsibility.
 */
export const REPLY_RETRIEVAL_RESPONSIBILITY = 'RETRIEVAL';

// ------------------------------------------------------------------------------------------------- the item index
/**
 * ISR-01 Stage 5 (0291): a text longer than the embedding input arrives as several parts, so one batch may carry far more
 * text than one provider request takes (300,000 tokens; a token is at least one byte). The batch is split, never cut.
 */
export const MAX_EMBEDDING_REQUEST_BYTES = 250_000;
export interface KnowledgeEmbeddingWorkItem {
  readonly item_kind: string;
  readonly item_id: string;
  readonly embedding_text: string;
  readonly content_sha256: string;
  readonly vector_known: boolean;
}

export interface KnowledgeEmbeddingIndexCycle {
  readonly read: number;
  /** Distinct texts sent to the embedder (one per content digest; none for a digest already embedded). */
  readonly embeddedTexts: number;
  readonly outcomes: Readonly<Record<string, number>>;
}

/**
 * One person's index cycle for one responsibility (KnowledgeEmbeddingIndexWorker runs it for each claimed person, 0251). EMBED ONCE PER DIGEST: the work
 * already marks digests the person has a vector of (recorded with no vector: the database reuses it); every other digest
 * is embedded once, however many items share it, in one call under the person's attribution. The database re-checks the
 * mode, the fences and the epoch the work began with (p_epoch) at each record.
 */
export async function runKnowledgeEmbeddingIndexCycle(api: UnifiedRetrievalRpc, embedder: ReadingEmbedder,
  options: { readonly userId: string; readonly responsibility: string; readonly epoch: number; readonly timeoutMs: number }): Promise<KnowledgeEmbeddingIndexCycle> {
  const { model, dimensions } = embedder.configuration;
  if (!UUID.test(options.userId) || !Number.isSafeInteger(options.epoch) || options.epoch < 1) throw new Error('KNOWLEDGE_EMBEDDING_CYCLE_INVALID');
  const work = await api.rpc<KnowledgeEmbeddingWorkItem[]>('server_read_knowledge_embedding_work_v1', {
    p_user_id: options.userId, p_responsibility: options.responsibility, p_embedding_model: model, p_dimensions: dimensions, p_limit: MAX_KNOWLEDGE_EMBEDDING_BATCH,
  });
  // ISR-01 (0251): a kind outside the stage's (an episode digest before WP2.2) is an integrity failure: nothing is embedded.
  if (!Array.isArray(work) || work.length > MAX_KNOWLEDGE_EMBEDDING_BATCH || work.some((item) => !STAGE_INDEX_KINDS.has(String(item?.item_kind)) || !UUID.test(String(item?.item_id))
    || typeof item?.embedding_text !== 'string' || item.embedding_text.trim().length === 0 || !SHA.test(String(item?.content_sha256)) || sha256(item.embedding_text) !== item.content_sha256)) {
    throw new Error('KNOWLEDGE_EMBEDDING_WORK_INTEGRITY');
  }
  const toEmbed = new Map<string, string>();
  for (const item of work) if (!item.vector_known && !toEmbed.has(item.content_sha256)) toEmbed.set(item.content_sha256, item.embedding_text);
  const digests = [...toEmbed.keys()];
  const vectors = new Map<string, number[]>();
  if (digests.length > 0) {
    const requests: string[][] = [];
    let bytes = Infinity;
    for (const digest of digests) {
      const size = Buffer.byteLength(toEmbed.get(digest) as string, 'utf8');
      if (bytes + size > MAX_EMBEDDING_REQUEST_BYTES) { requests.push([]); bytes = 0; }
      requests[requests.length - 1].push(digest);
      bytes += size;
    }
    for (const request of requests) {
      const made = await runWithAiUsageAttribution({ userId: options.userId },
        () => embedder.embed(request.map((d) => toEmbed.get(d) as string), { timeoutMs: options.timeoutMs }));
      if (!Array.isArray(made) || made.length !== request.length) throw new Error('KNOWLEDGE_EMBEDDING_PROVIDER_SHAPE');
      request.forEach((d, i) => vectors.set(d, made[i]));
    }
  }
  const outcomes: Record<string, number> = {};
  for (const item of work) {
    const [row] = await api.rpc<{ outcome: string }[]>('server_record_knowledge_embedding_v1', {
      p_user_id: options.userId, p_responsibility: options.responsibility, p_epoch: options.epoch, p_item_kind: item.item_kind, p_item_id: item.item_id,
      p_embedding_model: model, p_dimensions: dimensions, p_content_sha256: item.content_sha256, p_embedding: vectors.get(item.content_sha256) ?? null,
    });
    const outcome = row?.outcome ?? 'UNKNOWN';
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
  return { read: work.length, embeddedTexts: digests.length, outcomes };
}
