import { verifyMemoryProposals } from './personal-understanding-capture.verifier';
import { memoryRetrievalTerms } from '../memory/memory-retrieval-terms';

describe('S8A-03 CP2 Personal Understanding verifier - backfill index', () => {
  const memories = [
    { handle: 'm1', memoryId: '00000000-0000-4000-8000-000000000001', type: 'PERSONAL_FACT' as const, content: 'أنا ساكن في المعادي.' },
    { handle: 'm2', memoryId: '00000000-0000-4000-8000-000000000002', type: 'TEMPORARY_STATE' as const, content: 'عندي امتحان بكرة.' },
    { handle: 'm3', memoryId: '00000000-0000-4000-8000-000000000003', type: 'PERSONAL_FACT' as const, content: 'كنت بشتغل في البنك.' },
    { handle: 'm4', memoryId: '00000000-0000-4000-8000-000000000004', type: 'GOAL' as const, content: 'عايز أتعلم ألماني.' },
  ];

  it('indexes every supplied Memory under its own words, adding only verified readings of the model', () => {
    const rows = verifyMemoryProposals([
      { handle: 'm1', slot: 'RESIDENCE', temporal: 'CURRENT', keys: ['سكن', 'home'] },
      { handle: 'm2', slot: 'STUDY', temporal: 'CURRENT', keys: ['exam'] },
      { handle: 'm3', slot: 'EMPLOYER', temporal: 'CURRENT', keys: ['شغل'] },
      { handle: 'm9', slot: 'RESIDENCE', temporal: 'CURRENT', keys: ['ignored'] },
    ], memories);
    expect(rows.map((row) => [row.memoryId.slice(-1), row.slot, row.temporal])).toEqual([
      ['1', 'RESIDENCE', 'CURRENT'],
      ['2', 'STUDY', 'CURRENT'], // the model's reading of the time decides, not the stored type (ISR-01 Stage 5, R-5)
      ['3', 'EMPLOYER', 'CURRENT'], // «كنت» does not overrule the model's reading: no past-tense word decides (PO 2026-12-22, §7D)
      ['4', null, 'CURRENT'], // no proposal: own words only
    ]);
    expect(rows[0].terms).toEqual(expect.arrayContaining([...memoryRetrievalTerms('المعادي'), 'home']));
    expect(rows.flatMap((row) => row.terms)).not.toContain('ignored');
  });

  it('ignores a malformed or repeated handle proposal and keeps the Memory findable by its own words', () => {
    const rows = verifyMemoryProposals([
      { handle: 'm1', slot: 'HOME' as never, temporal: 'CURRENT', keys: ['سكن'] },
      { handle: 'm4', slot: null, temporal: 'PLANNED', keys: ['german'] },
      { handle: 'm4', slot: 'STUDY', temporal: 'CURRENT', keys: ['study'] },
    ], memories);
    expect([rows[1].slot, rows[1].temporal]).toEqual([null, 'TEMPORARY']); // no reading of the model's: the stored type stands in
    expect(rows[0].slot).toBeNull();
    expect(rows[0].terms).not.toContain('سكن');
    expect([rows[3].slot, rows[3].temporal]).toEqual([null, 'PLANNED']);
    expect(rows[3].terms).toContain('german');
    expect(rows[3].terms).not.toContain('study');
  });
});
