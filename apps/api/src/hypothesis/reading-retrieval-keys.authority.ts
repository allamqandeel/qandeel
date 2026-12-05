import { memoryIndexTerms } from '../memory/memory-retrieval-terms';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214; the Product Owner's directive, 2026-12-04) - Reading Retrieval Keys.
// When the generation proposes a Reading it also writes, in the SAME call, a few short keys for the situations the
// understanding may bear on (the person's own wording, Egyptian Arabic, Modern Standard Arabic, English). They exist only
// to FIND the Reading later - the Reading-terms door and the Reading's embedding text: never knowledge, never shown, never
// a fact about the person, never Evidence.
//
// Because they are a retrieval aid and not a judgement, a malformed key never costs the person a Reading: the server keeps
// exactly the keys that satisfy the database's key law (0214 `reading_retrieval_keys_valid_v1`, the 0171 Memory key law)
// and drops the rest, in the model's order. The index terms are the Reading's own words, then its keys, through the ONE
// tokenizer of 0171 (`memoryIndexTerms`), filtered to the database's term law. Every accepted candidate carries one entry,
// possibly with no key (the explicit statement that it has none); the database judges the set when it persists the
// Readings, in the same transaction (the Option R pattern of 0213).

export const MAX_READING_RETRIEVAL_KEYS = 16;
export const MAX_READING_RETRIEVAL_KEY_CHARACTERS = 48;
/** A structural sanity bound on what the model may send at all (the strict schema asks for at most sixteen). */
export const MAX_PROPOSED_READING_RETRIEVAL_KEYS = 64;
export const MAX_READING_RETRIEVAL_TERMS = 64;

export interface DurableReadingRetrievalKeys {
  readonly hypothesisId: string;
  readonly retrievalKeys: readonly string[];
  readonly retrievalTerms: readonly string[];
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;
const codePoints = (value: string): number => [...value].length;

/** The lawful keys of a proposal, in order: trimmed, 1-48 characters, single-line, distinct, at most sixteen. */
export function lawfulRetrievalKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const keys: string[] = [];
  for (const raw of value.slice(0, MAX_PROPOSED_READING_RETRIEVAL_KEYS)) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim();
    if (key.length === 0 || codePoints(key) > MAX_READING_RETRIEVAL_KEY_CHARACTERS || CONTROL.test(key) || keys.includes(key)) continue;
    keys.push(key);
    if (keys.length === MAX_READING_RETRIEVAL_KEYS) break;
  }
  return keys;
}

/** The Reading's index terms: its statement's words, then its keys', through the one tokenizer, under the term law. */
export function readingRetrievalTerms(statement: string, keys: readonly string[]): string[] {
  return memoryIndexTerms(statement, keys)
    .filter((term) => codePoints(term) >= 2 && codePoints(term) <= MAX_READING_RETRIEVAL_KEY_CHARACTERS && !/\s/u.test(term))
    .slice(0, MAX_READING_RETRIEVAL_TERMS);
}

/** The one durable entry of an accepted candidate. */
export function readingRetrievalEntry(hypothesisId: string, statement: string, proposedKeys: unknown): DurableReadingRetrievalKeys {
  const retrievalKeys = lawfulRetrievalKeys(proposedKeys);
  return { hypothesisId, retrievalKeys, retrievalTerms: readingRetrievalTerms(statement, retrievalKeys) };
}
