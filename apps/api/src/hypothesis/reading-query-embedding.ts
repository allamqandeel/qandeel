import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { createReadingEmbedder, readingQueryText, readReadingEmbeddingsSettings, type ReadingEmbedder, type ReadingEmbeddingConfiguration, type ReadingMeaningDoor } from '../model-router/embeddings/reading-embedder';
import type { ReadingContextQuery } from './hypothesis.types';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214) - the turn's meaning-door query. The turn's own words are embedded once,
// under the reply's attribution scope (one accounted call, family READING_RETRIEVAL_EMBEDDING), bounded by its own timeout
// well inside the reply's shared foreground read budget. ANY failure - no attribution, the ledger, the provider, the
// timeout, a malformed answer - is DEGRADED: the read runs with its lexical doors exactly as before, and nothing else
// changes. It never throws and never substitutes another model.

/** Nest injection token; absent (null) when READING_EMBEDDINGS is off. */
export const READING_QUERY_EMBEDDING = Symbol('READING_QUERY_EMBEDDING');

export type ReadingQueryOutcome =
  | { readonly state: 'QUERIED'; readonly query: ReadingContextQuery }
  /** The turn has no words to embed: no meaning door, nothing failed. */
  | { readonly state: 'NO_QUERY' }
  /** CTKL-01: the operator closed the meaning door (READING_MEANING_DOOR=closed, the safety switch) - nothing is embedded, the lexical path only. */
  | { readonly state: 'UNCALIBRATED' }
  | { readonly state: 'DEGRADED' };

export interface ReadingQueryEmbedding {
  readonly configuration: ReadingEmbeddingConfiguration;
  embedQuery(content: string): Promise<ReadingQueryOutcome>;
}

// CTKL-01 (0227): the query carries no k. 0218's READING_MEANING_DOOR_LIMIT is retired: the door's breadth is the door bound
// every door has, and what it offers is decided by the database from the evidence it already computes (its margin over the
// person's own similarity distribution for the turn). The door is open wherever the embedder is configured; closing it stays
// an operator decision (C-18, the safety switch): CLOSED embeds nothing and answers UNCALIBRATED, exactly the lexical path.
export function readingQueryEmbedding(embedder: ReadingEmbedder, timeoutMs: number, door: ReadingMeaningDoor): ReadingQueryEmbedding {
  return {
    configuration: embedder.configuration,
    async embedQuery(content) {
      const text = readingQueryText(content);
      if (text === null) return { state: 'NO_QUERY' };
      if (door !== 'OPEN') return { state: 'UNCALIBRATED' };
      const controller = new AbortController();
      let timer: NodeJS.Timeout | undefined;
      const expiry = new Promise<never>((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new Error('READING_QUERY_EMBEDDING_TIMEOUT')); }, timeoutMs);
        timer.unref?.();
      });
      try {
        const [vector] = await Promise.race([embedder.embed([text], { timeoutMs, signal: controller.signal }), expiry]);
        if (!Array.isArray(vector) || vector.length !== embedder.configuration.dimensions) return { state: 'DEGRADED' };
        return { state: 'QUERIED', query: { embedding: vector, model: embedder.configuration.model, dimensions: embedder.configuration.dimensions } };
      } catch {
        return { state: 'DEGRADED' };
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
  };
}

/** The production composition: null (off) unless READING_EMBEDDINGS=openai; a misconfiguration stops the API. */
export function productionReadingQueryEmbedding(environment: NodeJS.ProcessEnv = process.env): ReadingQueryEmbedding | null {
  const settings = readReadingEmbeddingsSettings(environment);
  if (settings === null) return null;
  return readingQueryEmbedding(createReadingEmbedder(settings, environment, productionAiProviderCallAccounting()), settings.queryTimeoutMs, settings.meaningDoor);
}
