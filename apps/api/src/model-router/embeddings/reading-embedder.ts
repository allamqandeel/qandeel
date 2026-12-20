import type { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import { accountedOpenAIEmbeddingsClient } from '../../ai-usage/accounted-provider-clients';
import { createOpenAIClient, OPENAI_EMBEDDING_MODEL, requireOpenAIQualification } from '../providers/openai/openai-client';
import { openAIReadingEmbedder } from './openai-reading-embedder';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214; the Product Owner's "OpenAI Intelligence Adoption, Hybrid Retrieval"
// directive, 2026-12-04) - THE seam of Reading embeddings. An embedding RETRIEVES CANDIDATES ONLY: it opens one more door
// of the reply-context read (the meaning door), and the model still decides what is relevant. Nothing an embedding returns
// is knowledge, is shown, or is stored anywhere but the user-scoped index of 0214.
//
// The one provider is OpenAI `text-embedding-3-small`, through the SAME qualification gate as the brain (synthetic data
// only; a production process refuses it), the same accounting boundary (one ledger row per attempt, its own family and
// operation, settled through settle v2) and the same transport posture (a fixed endpoint, zero retries, bounded and
// abortable). There is no fallback provider and no silent substitute: when the embedder is off, absent or failing, the
// read keeps its lexical doors exactly as before (degradation, never a different model).

/**
 * The ONE approved length (the Product Owner's decision of 2026-12-05, after the 512 / 768 / 1536 evaluation of record §17.8):
 * 0216 stores `vector(768)` and refuses any other configuration at every command and at the read, so a vector of another
 * length can never be written, asked with, or mixed into the index.
 */
export const READING_EMBEDDING_DIMENSIONS = [768] as const;
export type ReadingEmbeddingDimensions = typeof READING_EMBEDDING_DIMENSIONS[number];

/** The configured length, sent as `dimensions` on every request (the model's own default, 1536, is never used). */
export const DEFAULT_READING_EMBEDDING_DIMENSIONS: ReadingEmbeddingDimensions = 768;

/** One batch of the index = one call; equal to the work read's own bound (0214 `server_read_reading_embedding_work_v1`). */
export const MAX_READING_EMBEDDING_BATCH = 64;

export interface ReadingEmbeddingConfiguration {
  readonly model: typeof OPENAI_EMBEDDING_MODEL;
  readonly dimensions: ReadingEmbeddingDimensions;
}

/** Raised for every embedder failure; it carries no provider text, no input and no vector. */
export class ReadingEmbeddingUnavailableError extends Error {
  constructor(message = 'The Reading embedder is unavailable.') {
    super(message);
    this.name = 'ReadingEmbeddingUnavailableError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * ISR-01 Stage 3 (0284, finding F-2): what an embedding request is FOR, when its caller is not the Reading index or the
 * turn's query. It travels as one constant request header (`EMBEDDING_PURPOSE_HEADER`), content-free, so an evaluation
 * harness can tell the stewardship topic vectors' cost from every other embedding's; the provider ignores it. The product
 * ledger files every embedding under READING_RETRIEVAL_EMBEDDING (its family CHECK has no other embedding family).
 */
export const EMBEDDING_PURPOSES = ['stewardship-topic-v1'] as const;
export type EmbeddingPurpose = typeof EMBEDDING_PURPOSES[number];
export const EMBEDDING_PURPOSE_HEADER = 'x-andeel-embedding-purpose';

export interface ReadingEmbedder {
  readonly configuration: ReadingEmbeddingConfiguration;
  /** One vector per text, in order, each of exactly `configuration.dimensions` finite numbers, never the zero vector. */
  embed(texts: readonly string[], options: { readonly timeoutMs: number; readonly signal?: AbortSignal; readonly purpose?: EmbeddingPurpose }): Promise<number[][]>;
}

/**
 * CTKL-01 (controlled amendment C-18, the TASK 6 product-outcome correction): the meaning door is an operational SAFETY
 * SWITCH. Where an operator configured the embedder (READING_EMBEDDINGS=openai) the door is OPEN by default - the index the
 * worker builds is the index the reply reads, so a configured embedder always exercises hybrid retrieval (the Product
 * Owner's 2026-12-06 directive: disabled is not proof). READING_MEANING_DOOR=closed shuts it: no turn is embedded (no per-turn
 * provider call, no cost) and retrieval is exactly the lexical path (state UNCALIBRATED). Open: the turn is embedded and the
 * database decides what the door offers - there is no k to set. The index worker is not gated by it (READING_EMBEDDINGS
 * alone governs the index). Production is unchanged: READING_EMBEDDINGS defaults to off and the embedder is refused in a
 * production process (requireOpenAIQualification), so there the read is the lexical path (QAN-BL-CTX-01 limb (b)).
 */
export type ReadingMeaningDoor = 'OPEN' | 'CLOSED';

export interface ReadingEmbeddingsSettings {
  readonly configuration: ReadingEmbeddingConfiguration;
  /** READING_MEANING_DOOR: open (the default once the embedder is configured) | closed (the safety switch). */
  readonly meaningDoor: ReadingMeaningDoor;
  /** The turn's query embedding: bounded well inside the reply's shared foreground read budget; on expiry, no meaning door. */
  readonly queryTimeoutMs: number;
  /** One index batch. */
  readonly indexTimeoutMs: number;
  /** The index worker's period. */
  readonly indexIntervalMs: number;
}

const QUERY_TIMEOUT_DEFAULT_MS = 1_200;
const INDEX_TIMEOUT_DEFAULT_MS = 15_000;
const INDEX_INTERVAL_DEFAULT_MS = 30_000;

function integerSetting(environment: NodeJS.ProcessEnv, name: string, fallback: number, min: number, max: number): number {
  const raw = environment[name]?.trim();
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${name} must be an integer from ${min} to ${max}.`);
  return value;
}

/**
 * `READING_EMBEDDINGS` is `off` (the default: no index, no meaning door, the lexical doors only) or `openai`. Anything
 * else stops the API: an operator never gets an embedder they did not name. The timeouts are operational bounds, recorded
 * as provisional until the first approved real-provider measurement; none of them is a relevance threshold.
 */
export function readReadingEmbeddingsSettings(environment: NodeJS.ProcessEnv): ReadingEmbeddingsSettings | null {
  const mode = environment.READING_EMBEDDINGS?.trim().toLowerCase() || 'off';
  if (mode === 'off') return null;
  if (mode !== 'openai') throw new Error('READING_EMBEDDINGS must be off or openai.');
  refuseRetiredMeaningSettings(environment);
  const rawDimensions = environment.OPENAI_EMBEDDING_DIMENSIONS?.trim();
  const dimensions = rawDimensions ? Number(rawDimensions) : DEFAULT_READING_EMBEDDING_DIMENSIONS;
  if (!(READING_EMBEDDING_DIMENSIONS as readonly number[]).includes(dimensions)) {
    throw new Error(`OPENAI_EMBEDDING_DIMENSIONS must be ${READING_EMBEDDING_DIMENSIONS.join(', ')} (the one approved configuration; unset means it).`);
  }
  return {
    configuration: { model: OPENAI_EMBEDDING_MODEL, dimensions: dimensions as ReadingEmbeddingDimensions },
    meaningDoor: meaningDoorGate(environment),
    queryTimeoutMs: integerSetting(environment, 'READING_EMBEDDING_QUERY_TIMEOUT_MS', QUERY_TIMEOUT_DEFAULT_MS, 100, 4_000),
    indexTimeoutMs: integerSetting(environment, 'READING_EMBEDDING_INDEX_TIMEOUT_MS', INDEX_TIMEOUT_DEFAULT_MS, 1_000, 60_000),
    indexIntervalMs: integerSetting(environment, 'READING_EMBEDDING_INDEX_INTERVAL_MS', INDEX_INTERVAL_DEFAULT_MS, 5_000, 3_600_000),
  };
}

/** READING_MEANING_DOOR: absent / empty = open (the embedder is configured); open or closed (any case); anything else stops the API. */
function meaningDoorGate(environment: NodeJS.ProcessEnv): ReadingMeaningDoor {
  const raw = environment.READING_MEANING_DOOR?.trim().toLowerCase() || 'open';
  if (raw === 'open') return 'OPEN';
  if (raw === 'closed') return 'CLOSED';
  throw new Error('READING_MEANING_DOOR must be open or closed (unset means open; closed is the operational safety switch).');
}

/**
 * CTKL-01: the meaning door's retired settings stop the API, so an operator never believes one still applies.
 *  - READING_MEANING_MIN_SIMILARITY (0215's absolute floor), retired by 0218: no absolute similarity separates related from
 *    unrelated Readings (record §18.3).
 *  - READING_MEANING_DOOR_LIMIT (0218's k), retired by 0227: the door no longer has a k. It considers the nearest current
 *    Readings up to the door bound every door has and offers on its own only its evidence head (a margin over the person's
 *    own similarity distribution for the turn of at least sqrt(2 ln n)), else the nearest alone - decided in the database
 *    from what the door already computes (get_my_reading_context_v5); the reply's token budget then decides how much.
 */
function refuseRetiredMeaningSettings(environment: NodeJS.ProcessEnv): void {
  if (environment.READING_MEANING_MIN_SIMILARITY !== undefined && environment.READING_MEANING_MIN_SIMILARITY.trim() !== '') {
    throw new Error('READING_MEANING_MIN_SIMILARITY is retired (the meaning door has no similarity floor): remove it.');
  }
  if (environment.READING_MEANING_DOOR_LIMIT !== undefined && environment.READING_MEANING_DOOR_LIMIT.trim() !== '') {
    throw new Error('READING_MEANING_DOOR_LIMIT is retired (0227: the meaning door has no k - it offers its evidence head, else the nearest): remove it; READING_MEANING_DOOR=open opens the door.');
  }
}

/** The production embedder: the accounted OpenAI transport, behind the brain's own qualification gate. */
export function createReadingEmbedder(
  settings: ReadingEmbeddingsSettings,
  environment: NodeJS.ProcessEnv,
  accounting: AiProviderCallAccounting,
): ReadingEmbedder {
  const apiKey = requireOpenAIQualification(environment, 'Reading embeddings');
  const client = createOpenAIClient({ apiKey, timeoutMs: Math.max(settings.queryTimeoutMs, settings.indexTimeoutMs) });
  return openAIReadingEmbedder(accountedOpenAIEmbeddingsClient(client, accounting), settings.configuration);
}

/** The embedding text of a turn, the meaning door's query: its own words, unchanged. */
export function readingQueryText(content: string): string | null {
  const text = content.trim();
  return text.length > 0 ? text : null;
}
