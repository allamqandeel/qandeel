import { createHash } from 'node:crypto';
import { memoryRetrievalTerms } from '../../memory/memory-retrieval-terms';
import { ReadingEmbeddingUnavailableError, type ReadingEmbedder, type ReadingEmbeddingDimensions } from './reading-embedder';
import { OPENAI_EMBEDDING_MODEL } from '../providers/openai/openai-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214) - the FAKE Reading embedder, for tests and local proofs ONLY. It is deterministic,
// calls no provider and costs nothing: each retrieval term of the text (the one tokenizer of 0171) is hashed onto a few
// signed coordinates, and the sum is normalized to unit length. Two texts are therefore similar exactly as far as they
// share words - a hashed bag of words, NOT meaning. It proves the plumbing (the index lifecycle, the meaning door, the
// fusion, the degradation) and never the semantic quality of text-embedding-3-small, which only the approved real-provider
// verification can measure.
//
// It is never selectable by an environment variable: its vectors would carry the real model's configuration name, and a
// running API that wrote them would mix them into the real index. Tests and proofs construct it explicitly.

const COORDINATES_PER_TERM = 3;

export function fakeReadingEmbedder(dimensions: ReadingEmbeddingDimensions, options: { readonly fail?: () => boolean } = {}): ReadingEmbedder & { readonly calls: number } {
  let calls = 0;
  return {
    configuration: { model: OPENAI_EMBEDDING_MODEL, dimensions },
    get calls() { return calls; },
    async embed(texts, embedOptions) {
      calls += 1;
      if (embedOptions.signal?.aborted || options.fail?.()) throw new ReadingEmbeddingUnavailableError('The fake embedder was told to fail.');
      return texts.map((text) => fakeVector(text, dimensions));
    },
  };
}

export function fakeVector(text: string, dimensions: number): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const terms = memoryRetrievalTerms(text);
  for (const term of terms.length > 0 ? terms : [text]) {
    const digest = createHash('sha256').update(term, 'utf8').digest();
    for (let k = 0; k < COORDINATES_PER_TERM; k += 1) {
      const at = digest.readUInt32BE(k * 4) % dimensions;
      vector[at] += (digest[16 + k] & 1) === 0 ? 1 : -1;
    }
  }
  const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0));
  if (norm === 0) {
    vector[createHash('sha256').update(text, 'utf8').digest().readUInt32BE(0) % dimensions] = 1;
    return vector;
  }
  return vector.map((x) => x / norm);
}
