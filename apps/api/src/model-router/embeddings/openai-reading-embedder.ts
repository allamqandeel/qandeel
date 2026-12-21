import {
  EMBEDDING_PURPOSE_HEADER, EMBEDDING_PURPOSES, MAX_READING_EMBEDDING_BATCH, ReadingEmbeddingUnavailableError, type ReadingEmbedder, type ReadingEmbeddingConfiguration,
} from './reading-embedder';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214): the OpenAI Embeddings transport of the Reading embedder. One call per batch, the
// configured model and dimensions only, float encoding (no base64 decoding), zero retries, the caller's timeout and abort
// signal. The answer is read without trust: exactly one vector per input, each index once, each vector of exactly the
// configured length, finite and not zero - anything else is the embedder being unavailable, never a partial answer.

export interface OpenAIEmbeddingsRequest {
  readonly model: ReadingEmbeddingConfiguration['model'];
  readonly input: string[];
  readonly dimensions: number;
  readonly encoding_format: 'float';
}

export interface OpenAIEmbeddingsResponse {
  readonly data?: ReadonlyArray<{ readonly index?: unknown; readonly embedding?: unknown }> | null;
  readonly usage?: { readonly prompt_tokens?: unknown; readonly total_tokens?: unknown } | null;
}

export interface OpenAIEmbeddingsClient {
  embeddings: {
    create(body: OpenAIEmbeddingsRequest, options: { timeout: number; maxRetries: 0; signal?: AbortSignal; headers?: Record<string, string> }): Promise<OpenAIEmbeddingsResponse>;
  };
}

export function openAIReadingEmbedder(client: OpenAIEmbeddingsClient, configuration: ReadingEmbeddingConfiguration): ReadingEmbedder {
  return {
    configuration,
    async embed(texts, options) {
      if (texts.length < 1 || texts.length > MAX_READING_EMBEDDING_BATCH || texts.some((text) => typeof text !== 'string' || text.trim().length === 0)) {
        throw new ReadingEmbeddingUnavailableError('An embedding batch is one to sixty-four non-empty texts.');
      }
      const bounded = { timeout: options.timeoutMs, maxRetries: 0, ...(options.signal ? { signal: options.signal } : {}) } as const;
      // ISR-01 (0284): a known purpose only, as one constant content-free header (never anything of the texts).
      const purpose = options.purpose !== undefined && (EMBEDDING_PURPOSES as readonly string[]).includes(options.purpose) ? options.purpose : null;
      const response = await client.embeddings.create(
        { model: configuration.model, input: [...texts], dimensions: configuration.dimensions, encoding_format: 'float' },
        purpose === null ? bounded : { ...bounded, headers: { [EMBEDDING_PURPOSE_HEADER]: purpose } },
      );
      return readVectors(response, texts.length, configuration.dimensions);
    },
  };
}

/** Exactly `count` vectors of `dimensions` finite numbers, in input order; otherwise unavailable. */
export function readVectors(response: OpenAIEmbeddingsResponse, count: number, dimensions: number): number[][] {
  const data = response?.data;
  if (!Array.isArray(data) || data.length !== count) throw new ReadingEmbeddingUnavailableError('The provider did not return one vector per input.');
  const vectors: Array<number[] | undefined> = new Array(count).fill(undefined);
  for (const item of data) {
    const index = item?.index;
    const embedding = item?.embedding;
    if (!Number.isSafeInteger(index) || (index as number) < 0 || (index as number) >= count || vectors[index as number] !== undefined) {
      throw new ReadingEmbeddingUnavailableError('The provider returned an unexpected vector index.');
    }
    if (!Array.isArray(embedding) || embedding.length !== dimensions || !embedding.every((x) => typeof x === 'number' && Number.isFinite(x)) || embedding.every((x) => x === 0)) {
      throw new ReadingEmbeddingUnavailableError('The provider returned a vector of the wrong shape.');
    }
    vectors[index as number] = embedding as number[];
  }
  return vectors as number[][];
}
