import { comparisonTerms, cosine } from './topic-nearness';

// Every sentence is synthetic.

describe('comparison terms (the Memory index normaliser, stop list and light stem)', () => {
  it('folds Arabic letter forms and drops stop words, so spelling variants of one name meet', () => {
    expect(comparisonTerms('الإمتحان')).toEqual(comparisonTerms('الامتحان'));
    expect(comparisonTerms('the exam')).toEqual(new Set(['exam']));
    expect(comparisonTerms('German course')).toEqual(comparisonTerms('german courses'));
    expect(comparisonTerms(null)).toEqual(new Set());
  });

  it('cosine only when both vectors are supplied and comparable', () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], null)).toBeNull();
    expect(cosine([1, 0], [1, 0, 0])).toBeNull();
    expect(cosine([0, 0], [1, 0])).toBeNull();
  });
});
