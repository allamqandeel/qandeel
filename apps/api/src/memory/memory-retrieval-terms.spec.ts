import { memoryIndexTerms, memoryQueryTerms, memoryStatementTerms, memoryRetrievalTerms } from './memory-retrieval-terms';

// CTKL-01 0229 (O-2): the lone «ل» proclitic on the QUERY side. Additive only: what the index stores, what the recent
// ranking compares and what Memory-control resolution reads are unchanged.
describe('CTKL-01 0229 O-2: the lone «ل» proclitic in the semantic query terms', () => {
  it('«لأختي» also asks with the term a Memory about «أختي» is indexed under', () => {
    const indexed = memoryIndexTerms('أختي اسمها لينا وبتشتغل دكتورة', []);
    const asked = memoryQueryTerms('هجيب هدية لأختي');
    expect(asked.some((term) => indexed.includes(term))).toBe(true);
    // without the variant the established terms alone never met it (the gap O-2 names)
    expect(memoryRetrievalTerms('هجيب هدية لأختي').some((term) => indexed.includes(term) && term !== 'لينا')).toBe(false);
  });

  it('keeps every established term first and in its order', () => {
    for (const text of ['هجيب هدية لأختي', 'رحت لصاحبي امبارح', 'للهدوء بس', 'what did I tell you about my sister?', 'لما رحت الشغل']) {
      const established = memoryRetrievalTerms(text);
      expect(memoryQueryTerms(text).slice(0, established.length)).toEqual(established);
    }
  });

  it('adds nothing for «لل» (already stripped), a stop word, a short word or a non-Arabic word', () => {
    expect(memoryQueryTerms('للهدوء')).toEqual(memoryRetrievalTerms('للهدوء'));
    expect(memoryQueryTerms('ليه لما لسه')).toEqual(memoryRetrievalTerms('ليه لما لسه'));
    expect(memoryQueryTerms('lunch with my sister')).toEqual(memoryRetrievalTerms('lunch with my sister'));
  });

  it('ISR-01 Stage 5 (0291): a statement is indexed by all of its words, not by its opening; the Readings\' own bound is unchanged', () => {
    const words = Array.from({ length: 150 }, (_, n) => `كلمه${n}`);
    expect(memoryStatementTerms(words.join(' '), ['مفتاح'])).toHaveLength(151);
    expect(memoryStatementTerms(words.join(' '), [])).toEqual(expect.arrayContaining(memoryRetrievalTerms(words[149])));
    expect(memoryIndexTerms(words.join(' '), [])).toHaveLength(64);
  });

  it('ISR-01 Stage 5 Step 1: a listed particle selects nothing in the form it is compared in', () => {
    expect(memoryRetrievalTerms('على')).toEqual([]);
    expect(memoryRetrievalTerms('على البحر')).toEqual(memoryRetrievalTerms('البحر'));
  });

  it('leaves the index side and the stem untouched', () => {
    expect(memoryIndexTerms('لأختي', [])).toEqual(memoryRetrievalTerms('لأختي'));
  });
});
