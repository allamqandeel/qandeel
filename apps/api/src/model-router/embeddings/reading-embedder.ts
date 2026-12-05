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

/** The three dimensions the directive names, evaluated on one fixture (0214 refuses any other). */
export const READING_EMBEDDING_DIMENSIONS = [512, 768, 1536] as const;
export type ReadingEmbeddingDimensions = typeof READING_EMBEDDING_DIMENSIONS[number];

/** The model's own default length (OpenAI: text-embedding-3-small returns 1536 unless `dimensions` shortens it). */
export const DEFAULT_READING_EMBEDDING_DIMENSIONS: ReadingEmbeddingDimensions = 1536;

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

export interface ReadingEmbedder {
  readonly configuration: ReadingEmbeddingConfiguration;
  /** One vector per text, in order, each of exactly `configuration.dimensions` finite numbers, never the zero vector. */
  embed(texts: readonly string[], options: { readonly timeoutMs: number; readonly signal?: AbortSignal }): Promise<number[][]>;
}

export interface ReadingEmbeddingsSettings {
  readonly configuration: ReadingEmbeddingConfiguration;
  /** The turn's query embedding: bounded well inside the reply's shared foreground read budget; on expiry, no meaning door. */
  readonly queryTimeoutMs: number;
  /** One index batch. */
  readonly indexTimeoutMs: number;
  /** The index worker's period. */
  readonly indexIntervalMs: number;
  /**
   * CTKL-01 (0215): the meaning door's similarity floor for THIS configuration, measured on labelled synthetic data (the
   * calibration of record §17); null until measured - the door then stays closed (UNCALIBRATED) and no query is embedded,
   * so it never hands the model its nearest Readings merely because they are nearest.
   */
  readonly meaningMinSimilarity: number | null;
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
  const rawDimensions = environment.OPENAI_EMBEDDING_DIMENSIONS?.trim();
  const dimensions = rawDimensions ? Number(rawDimensions) : DEFAULT_READING_EMBEDDING_DIMENSIONS;
  if (!(READING_EMBEDDING_DIMENSIONS as readonly number[]).includes(dimensions)) {
    throw new Error(`OPENAI_EMBEDDING_DIMENSIONS must be one of ${READING_EMBEDDING_DIMENSIONS.join(', ')}.`);
  }
  return {
    configuration: { model: OPENAI_EMBEDDING_MODEL, dimensions: dimensions as ReadingEmbeddingDimensions },
    queryTimeoutMs: integerSetting(environment, 'READING_EMBEDDING_QUERY_TIMEOUT_MS', QUERY_TIMEOUT_DEFAULT_MS, 100, 4_000),
    indexTimeoutMs: integerSetting(environment, 'READING_EMBEDDING_INDEX_TIMEOUT_MS', INDEX_TIMEOUT_DEFAULT_MS, 1_000, 60_000),
    indexIntervalMs: integerSetting(environment, 'READING_EMBEDDING_INDEX_INTERVAL_MS', INDEX_INTERVAL_DEFAULT_MS, 5_000, 3_600_000),
    meaningMinSimilarity: similarityFloor(environment.READING_MEANING_MIN_SIMILARITY),
  };
}

/** READING_MEANING_MIN_SIMILARITY: absent (uncalibrated) or a finite cosine in [-1, 1]; anything else stops the API. */
function similarityFloor(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const floor = Number(value.trim());
  if (!Number.isFinite(floor) || floor < -1 || floor > 1) throw new Error('READING_MEANING_MIN_SIMILARITY must be a number between -1 and 1.');
  return floor;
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
