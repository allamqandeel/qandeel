/**
 * RECOVERY-01 Task 11 Copy Gate (APPROVED by the Product Owner, 2026-12-14): an English depth word that stands alone on a
 * chip starts with a capital ("The whole world", "← Threads"). Arabic, the words themselves, the sentences that use them
 * and the rail's rung names are unchanged.
 */
import { semanticDepthWord, spatialSentence } from '../../../orientation-chrome';
import { chipWord, cosmosProductCopy } from '../copy';

describe('Task 11 Copy Gate: the chip form of a depth word', () => {
  it('English: a chip word starts with a capital, the rest of the word unchanged', () => {
    const en = cosmosProductCopy('en');
    expect(en.wholeWorld).toBe('The whole world');
    expect(en.chip('threads')).toBe('Threads');
    expect(en.chip('readings and findings')).toBe('Readings and findings');
    // Already in chip form: unchanged (the field worlds' approved rung names).
    expect(en.rungs.SHARED.map(en.chip)).toEqual(['Far', 'Mid', 'Near']);
    expect(chipWord('en', '')).toBe('');
  });

  it('Arabic is returned exactly, and its chip words are the approved ones', () => {
    const ar = cosmosProductCopy('ar');
    expect(ar.wholeWorld).toBe(semanticDepthWord('ar', 'WORLD'));
    for (const word of [...ar.rungs.PERSONAL, ...ar.rungs.SHARED]) expect(ar.chip(word)).toBe(word);
    expect(chipWord('ar', 'العالم كله')).toBe('العالم كله');
  });

  it('only the chip form changes: the depth words, the rail rung names and the sentences keep their case', () => {
    expect(semanticDepthWord('en', 'WORLD')).toBe('the whole world');
    expect(semanticDepthWord('en', 'THREAD')).toBe('threads');
    expect(cosmosProductCopy('en').rungs.PERSONAL[1]).toBe('threads');
    expect(spatialSentence('en', { depth: 'THREAD', atWorldViewpoint: false })).toBe('Showing threads.');
    expect(spatialSentence('ar', { depth: 'THREAD', atWorldViewpoint: false })).toBe(`المعروض الآن: ${semanticDepthWord('ar', 'THREAD')}.`);
  });
});
