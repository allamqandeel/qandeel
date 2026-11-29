import { EXPORT_SAMPLES_PER_MS, planExportMix, type ExportJobRow } from './transient-export-plan';
import { EXPORT_AUDIO, HELD_SHORTENED_MS, MixFailure, PLAYBACK_AUDIO, planMix } from './transient-mix-plan';
import type { JobInputRow } from './transient-media.repository';

// S8B-07 CP2-A.2 CP-β.3 (0206) — an export part's rows into placements at 48 kHz, on the presentation clock. Pure; no audio.
const row = (over: Partial<ExportJobRow>): ExportJobRow => ({
  entry: 'SEGMENT', run_ordinal: null, offset_ms: null, storage_key: null, expected_duration_ms: null, generation: null, track: null,
  segment_index: null, content_type: null, byte_size: null, clock_start_ms: null, clock_end_ms: null, elapsed_ms: null,
  gap_kind: null, window_ordinal: null, selected_ordinal: null, ...over,
});
const key = (n: number) => `voice-call/00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const out = 'voice-transient/00000000-0000-4000-8000-000000000999';
const S = EXPORT_SAMPLES_PER_MS;

/**
 * The presentation: run 1 (a call, [1000, 25000) on its clock, a HELD of 16000 ms shown as 1500 ms → 9500 ms) at 0; a text
 * item of 4000 ms; the 1500 ms CROSS_RECORDING pause; run 2 ([500, 2500) → 2000 ms) at 15000. Total 17000 ms.
 */
const RUN1 = [
  row({ entry: 'RUN', run_ordinal: 1, offset_ms: 0, clock_start_ms: 1000, clock_end_ms: 25000 }),
  row({ entry: 'AUDIBLE', run_ordinal: 1, track: 'USER', clock_start_ms: 1000, clock_end_ms: 3000 }),
  row({ entry: 'AUDIBLE', run_ordinal: 1, track: 'QANDEEL', clock_start_ms: 2500, clock_end_ms: 5000 }),
  row({ entry: 'AUDIBLE', run_ordinal: 1, track: 'USER', clock_start_ms: 21000, clock_end_ms: 25000 }),
  row({ entry: 'HELD', run_ordinal: 1, clock_start_ms: 5000, clock_end_ms: 21000, elapsed_ms: 16000 }),
  row({ entry: 'SEGMENT', run_ordinal: 1, storage_key: key(1), track: 'USER', segment_index: 0, content_type: 'audio/ogg', byte_size: 10, clock_start_ms: 0, clock_end_ms: 4000 }),
  row({ entry: 'SEGMENT', run_ordinal: 1, storage_key: key(2), track: 'QANDEEL', segment_index: 0, content_type: 'audio/ogg', byte_size: 10, clock_start_ms: 2000, clock_end_ms: 6000 }),
  row({ entry: 'SEGMENT', run_ordinal: 1, storage_key: key(3), track: 'USER', segment_index: 2, content_type: 'audio/ogg', byte_size: 10, clock_start_ms: 20000, clock_end_ms: 26000 }),
];
const RUN2 = [
  row({ entry: 'RUN', run_ordinal: 2, offset_ms: 15000, clock_start_ms: 500, clock_end_ms: 2500 }),
  row({ entry: 'AUDIBLE', run_ordinal: 2, track: 'USER', clock_start_ms: 500, clock_end_ms: 2500 }),
  row({ entry: 'SEGMENT', run_ordinal: 2, storage_key: key(4), track: 'USER', segment_index: 0, content_type: 'audio/ogg', byte_size: 10, clock_start_ms: 0, clock_end_ms: 3000 }),
];
const job = (from: number, to: number) => row({ entry: 'JOB', run_ordinal: 1, storage_key: out, generation: 1, expected_duration_ms: to - from, clock_start_ms: from, clock_end_ms: to });

describe('one part: every run at its presentation start, the pauses and the reading time silent', () => {
  const plan = planExportMix([job(0, 17000), ...RUN1, ...RUN2]);

  it('is the video audio format (Q-1 / Q-2), never the playback one', () => {
    expect(plan.ownerKind).toBe('REPLAY_EXPORT');
    expect(plan.format).toEqual({ rate: 48_000, bitrate: '96k' });
    expect(plan.format).toBe(EXPORT_AUDIO);
    expect(plan.totalSamples).toBe(17000 * 48);
  });

  it('places run 1 as playback does (the HELD shown as 1500 ms), and run 2 at 15000 ms', () => {
    expect(plan.sources.map((s) => [s.storageKey, s.pieces])).toEqual([
      // USER [1000, 3000) of a segment starting at 0 → file 0.
      [key(1), [{ from: 1000 * S, to: 3000 * S, at: 0 }]],
      // QANDEEL [2500, 5000) of a segment starting at 2000 → file 1500.
      [key(2), [{ from: 500 * S, to: 3000 * S, at: 1500 * S }]],
      // USER [21000, 25000): after the HELD, file 4000 + 1500 = 5500 ms.
      [key(3), [{ from: 1000 * S, to: 5000 * S, at: 5500 * S }]],
      // Run 2 USER [500, 2500) at 15000.
      [key(4), [{ from: 500 * S, to: 2500 * S, at: 15000 * S }]],
    ]);
    expect(HELD_SHORTENED_MS).toBe(1500);
    expect(plan.sources.every((s) => s.toleranceSamples === 20 * S)).toBe(true);
  });
});

describe('a part is the presentation span [from, to): only what lies in it, moved to its start, cut exactly', () => {
  it('a part of run 2 alone holds run 2 at its offset inside the part', () => {
    const plan = planExportMix([job(14976, 17000), ...RUN2]);
    expect(plan.totalSamples).toBe((17000 - 14976) * S);
    expect(plan.sources.map((s) => s.pieces)).toEqual([[{ from: 500 * S, to: 2500 * S, at: 24 * S }]]);
  });

  it('a piece across a cut is split exactly: the first part keeps its head, the next part its tail', () => {
    const first = planExportMix([job(0, 1000), ...RUN1]);
    expect(first.sources.map((s) => [s.storageKey, s.pieces])).toEqual([[key(1), [{ from: 1000 * S, to: 2000 * S, at: 0 }]]]);
    const next = planExportMix([job(1000, 17000), ...RUN1, ...RUN2]);
    const user = next.sources.find((s) => s.storageKey === key(1))!;
    expect(user.pieces).toEqual([{ from: 2000 * S, to: 3000 * S, at: 0 }]);
    expect(next.sources.find((s) => s.storageKey === key(2))!.pieces).toEqual([{ from: 500 * S, to: 3000 * S, at: 500 * S }]);
  });

  it('a part whose length is not its span is never mixed', () => {
    expect(() => planExportMix([{ ...job(0, 17000), expected_duration_ms: 16999 }, ...RUN1])).toThrow(new MixFailure('LENGTH_MISMATCH'));
  });

  it('a run outside the part, a repeated run or an unknown container is refused', () => {
    expect(() => planExportMix([job(0, 1000), ...RUN2])).toThrow(MixFailure);
    expect(() => planExportMix([job(0, 17000), ...RUN1, ...RUN1])).toThrow(MixFailure);
    const wav = RUN1.map((r) => (r.storage_key === key(1) ? { ...r, content_type: 'audio/wav' } : r));
    expect(() => planExportMix([job(0, 17000), ...wav])).toThrow(new MixFailure('DECODE_FAILED'));
  });
});

describe('playback is unchanged', () => {
  it('a playback plan keeps the 0196 format (24 kHz, 32 kb/s)', () => {
    const rows: JobInputRow[] = [
      { entry: 'JOB', owner_kind: 'REPLAY_PLAYBACK', generation: 1, storage_key: out, expected_duration_ms: 2000, track: null, segment_index: null,
        content_type: null, byte_size: null, clock_start_ms: 500, clock_end_ms: 2500, elapsed_ms: null, gap_kind: null, window_ordinal: null, selected_ordinal: null },
    ];
    const plan = planMix(rows);
    expect(plan.format).toBe(PLAYBACK_AUDIO);
    expect(PLAYBACK_AUDIO).toEqual({ rate: 24_000, bitrate: '32k' });
  });
});
