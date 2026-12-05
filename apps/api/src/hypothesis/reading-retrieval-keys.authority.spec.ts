import { MAX_READING_RETRIEVAL_KEYS, MAX_READING_RETRIEVAL_TERMS, lawfulRetrievalKeys, readingRetrievalEntry, readingRetrievalTerms } from './reading-retrieval-keys.authority';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214): the server keeps exactly the keys that satisfy the database's key law
// (reading_retrieval_keys_valid_v1) and the terms that satisfy its term law (reading_retrieval_term_valid_v1); a malformed
// key never costs the person a Reading.
describe('Reading Retrieval Keys authority (0214)', () => {
  it('keeps the lawful keys in the model\'s order: trimmed, 1-48 characters, single-line, distinct, at most sixteen', () => {
    expect(lawfulRetrievalKeys(['  ضغط الوقت ', '', '   ', 'x'.repeat(49), 'x'.repeat(48), 'line\nbreak', 'tab\there', 'ضغط الوقت', 7, null, 'deadline'])).toEqual([
      'ضغط الوقت', 'x'.repeat(48), 'deadline',
    ]);
    // 48 code points, not UTF-16 units: an emoji-rich key at the boundary is kept.
    expect(lawfulRetrievalKeys(['😀'.repeat(48), '😀'.repeat(49)])).toEqual(['😀'.repeat(48)]);
    expect(lawfulRetrievalKeys(Array.from({ length: 30 }, (_, i) => `key ${i}`))).toHaveLength(MAX_READING_RETRIEVAL_KEYS);
    for (const absent of [undefined, null, 'key', { 0: 'key' }]) expect(lawfulRetrievalKeys(absent)).toEqual([]);
  });

  it('indexes the Reading\'s own words then its keys through the one tokenizer, under the term law', () => {
    const terms = readingRetrievalTerms('الضغط في الشغل بيأثر على قراراته', ['المدير', 'deadline pressure']);
    expect(terms.length).toBeGreaterThan(0);
    expect(terms.length).toBeLessThanOrEqual(MAX_READING_RETRIEVAL_TERMS);
    expect(new Set(terms).size).toBe(terms.length);
    for (const term of terms) { expect([...term].length).toBeGreaterThanOrEqual(2); expect([...term].length).toBeLessThanOrEqual(48); expect(term).not.toMatch(/\s/u); }
    expect(terms).toEqual(expect.arrayContaining(['deadline', 'pressure']));
  });

  it('gives every accepted candidate exactly one entry, possibly with no key', () => {
    expect(readingRetrievalEntry('h-1', 'statement words', undefined)).toEqual({ hypothesisId: 'h-1', retrievalKeys: [], retrievalTerms: readingRetrievalTerms('statement words', []) });
    expect(readingRetrievalEntry('h-2', 'statement', [' work ', 1]).retrievalKeys).toEqual(['work']);
  });
});
