// ISR-01 ARC 1 Stage 3 - how near two texts or two vectors are, for the creation-time duplicate guard. Pure; nearness never decides.
import { memoryRetrievalTerms } from '../../memory/memory-retrieval-terms';

/** The comparison terms of a text: the Memory index's normaliser, stop list and light stem. */
export function comparisonTerms(text: string | null): Set<string> {
  return new Set(text === null ? [] : memoryRetrievalTerms(text));
}

/** Cosine of two vectors; null when either is absent, empty, of another length, or zero. */
export function cosine(a: readonly number[] | null, b: readonly number[] | null): number | null {
  if (a === null || b === null || a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    na += a[index] * a[index];
    nb += b[index] * b[index];
  }
  return na === 0 || nb === 0 ? null : dot / Math.sqrt(na * nb);
}
