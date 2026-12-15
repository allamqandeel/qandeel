import { UnitHearingConfidenceReader } from './unit-hearing-confidence.reader';

/** ISR-01 WP1.4 — the reader is the database's answer, fail-closed; the mode gate itself is proven by verify-migration-0239. */
const U = '11111111-1111-4111-8111-111111111111';
const A = '22222222-2222-4222-8222-222222222222';
const B = '33333333-3333-4333-8333-333333333333';
const row = (unitId: string, mode = 'SHADOW') => ({
  unit_id: unitId, session_id: U, source_turn_id: U, source_modality: 'VOICE_NOTE', rule_version: 'UNIT_HEARING_V1', threshold_high: '0.85',
  word_count: 3, scored_word_count: 2, min_confidence: '0.4', doubtful_count: 2, high_impact_doubtful_count: 1, boundary_word_count: 0,
  doubtful_starts: [0, 7], doubtful_ends: [3, 10], doubtful_confidences: [null, '0.4'], doubtful_high_impact: [true, false], interpretation_mode: mode,
});
const api = (impl: (name: string, body: Record<string, unknown>) => unknown) => ({ rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) });

describe('ISR-01 WP1.4 UnitHearingConfidenceReader', () => {
  it('maps the database rows (numbers and offsets only), deduplicating and validating the ids it sends', async () => {
    const rpc = api(() => [row(A)]);
    const read = await new UnitHearingConfidenceReader(rpc as never).read(U, [A, A, 'not-a-uuid']);
    expect(rpc.rpc).toHaveBeenCalledWith('server_read_unit_hearing_v1', { p_user_id: U, p_unit_ids: [A] });
    expect(read).toEqual([{
      unitId: A, sessionId: U, sourceTurnId: U, sourceModality: 'VOICE_NOTE', ruleVersion: 'UNIT_HEARING_V1', thresholdHigh: 0.85, wordCount: 3,
      scoredWordCount: 2, minConfidence: 0.4, doubtfulCount: 2, highImpactDoubtfulCount: 1, boundaryWordCount: 0, doubtfulStarts: [0, 7],
      doubtfulEnds: [3, 10], doubtfulConfidences: [null, 0.4], doubtfulHighImpact: [true, false], interpretationMode: 'SHADOW',
    }]);
  });

  it('LEGACY / HELD (the database answers nothing): nothing; a row of any other mode or unit is never supplied', async () => {
    await expect(new UnitHearingConfidenceReader(api(() => []) as never).read(U, [A])).resolves.toEqual([]);
    await expect(new UnitHearingConfidenceReader(api(() => [row(A, 'LEGACY'), row(A, 'HELD'), row(B)]) as never).read(U, [A])).resolves.toEqual([]);
  });

  it('fail-closed: nothing when the database cannot answer; nothing asked for nothing', async () => {
    await expect(new UnitHearingConfidenceReader(api(() => { throw new Error('down'); }) as never).read(U, [A])).resolves.toEqual([]);
    const untouched = api(() => { throw new Error('must not be called'); });
    await expect(new UnitHearingConfidenceReader(untouched as never).read(U, [])).resolves.toEqual([]);
    await expect(new UnitHearingConfidenceReader(untouched as never).read('x', [A])).resolves.toEqual([]);
    expect(untouched.rpc).not.toHaveBeenCalled();
    await expect(new UnitHearingConfidenceReader(untouched as never).read(U, Array.from({ length: 2001 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`)))
      .rejects.toThrow('UNIT_HEARING_READ_TOO_MANY');
  });
});
