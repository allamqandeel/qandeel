import {
  EXPORT_AUDIO, MixFailure, NOTE_TOLERANCE_MS, RunTimeline, SEGMENT_TOLERANCE_MS, type MixPlan, type Piece, type SourcePlan,
} from './transient-mix-plan';

/**
 * S8B-07 CP2-A.2 CP-β.3 (migration 0206; the PO's Q-1 / Q-2, 2026-11-29) — the ONE translation of an export part's database
 * rows (`server_read_transient_export_job_v1`) into sample placements, at the video's audio format (48 kHz, AAC-LC 96 kb/s
 * mono). Pure: no I/O, no clock, no file. The worker executes it with the same mixer as playback.
 *
 * The part is a span [from, to) of the presentation clock — the phone's own clock (`replayPresentationClock`): each run's
 * file starts at its presentation start (the database's layout), and everything between the runs (the reading time of a
 * text item, the boundary pause) is silence materialized in the file. Inside a run, the placement is playback's exactly
 * (`RunTimeline`: only the AUDIBLE spans are heard, a HELD span over 3000 ms is presented as 1500 ms), moved by the run's
 * start and cut to the part. A cut lies in silence (0206 D), so nothing audible is ever split; the clipping below is exact
 * regardless.
 */
export const EXPORT_SAMPLES_PER_MS = EXPORT_AUDIO.rate / 1000;

/** One row of `server_read_transient_export_job_v1`: the JOB row, the RUN rows, their plan rows and their SEGMENT rows. */
export interface ExportJobRow {
  readonly entry: 'JOB' | 'RUN' | 'SEGMENT' | 'GAP' | 'WINDOW' | 'AUDIBLE' | 'MIX' | 'HELD';
  readonly run_ordinal: number | null;
  readonly offset_ms: string | number | null;
  readonly storage_key: string | null;
  readonly expected_duration_ms: string | number | null;
  readonly generation: number | null;
  readonly track: 'USER' | 'QANDEEL' | 'NOTE' | null;
  readonly segment_index: number | null;
  readonly content_type: string | null;
  readonly byte_size: string | number | null;
  readonly clock_start_ms: string | number | null;
  readonly clock_end_ms: string | number | null;
  readonly elapsed_ms: string | number | null;
  readonly gap_kind: string | null;
  readonly window_ordinal: number | null;
  readonly selected_ordinal: number | null;
}

const num = (value: string | number | null | undefined): number => {
  const n = Number(value);
  if (value === null || value === undefined || !Number.isSafeInteger(n)) throw new MixFailure('DECODE_FAILED');
  return n;
};

/** Cuts a piece to the part's samples [0, total): what lies outside is another part's. */
function clip(piece: Piece, total: number): Piece | null {
  const lead = Math.max(0, -piece.at);
  const at = piece.at + lead;
  const to = Math.min(piece.to, piece.from + lead + (total - at));
  const from = piece.from + lead;
  return from < to && at < total ? { from, to, at } : null;
}

/** The part's plan, or a MixFailure. `rows` is `server_read_transient_export_job_v1` in full. */
export function planExportMix(rows: readonly ExportJobRow[]): MixPlan {
  const job = rows.find((r) => r.entry === 'JOB');
  if (job === undefined || job.storage_key === null) throw new MixFailure('DECODE_FAILED');
  const partFrom = num(job.clock_start_ms);
  const partTo = num(job.clock_end_ms);
  const expectedMs = num(job.expected_duration_ms);
  if (!(0 <= partFrom && partFrom < partTo) || partTo - partFrom !== expectedMs) throw new MixFailure('LENGTH_MISMATCH');
  const spm = EXPORT_SAMPLES_PER_MS;
  const totalSamples = expectedMs * spm;
  const runs = rows.filter((r) => r.entry === 'RUN');
  if (new Set(runs.map((r) => r.run_ordinal)).size !== runs.length) throw new MixFailure('DECODE_FAILED');
  const sources: SourcePlan[] = [];
  for (const run of runs) {
    const ordinal = num(run.run_ordinal);
    const mine = rows.filter((r) => r.run_ordinal === ordinal);
    const timeline = new RunTimeline(num(run.clock_start_ms), num(run.clock_end_ms),
      mine.filter((r) => r.entry === 'HELD').map((r) => ({ a: num(r.clock_start_ms), b: num(r.clock_end_ms) })));
    // The run's file starts at its presentation start; the part starts at partFrom.
    const shift = num(run.offset_ms) - partFrom;
    if (shift + timeline.fileLengthMs <= 0 || shift >= expectedMs) throw new MixFailure('DECODE_FAILED');
    const audible = mine.filter((r) => r.entry === 'AUDIBLE').map((r) => {
      if (r.track !== 'USER' && r.track !== 'QANDEEL' && r.track !== 'NOTE') throw new MixFailure('DECODE_FAILED');
      return { track: r.track, a: num(r.clock_start_ms), b: num(r.clock_end_ms) };
    });
    for (const s of mine.filter((r) => r.entry === 'SEGMENT')) {
      if ((s.track !== 'USER' && s.track !== 'QANDEEL' && s.track !== 'NOTE') || s.storage_key === null) throw new MixFailure('DECODE_FAILED');
      if (s.content_type !== 'audio/ogg' && s.content_type !== 'audio/mp4') throw new MixFailure('DECODE_FAILED');
      const spans = audible.filter((x) => x.track === s.track);
      // A note has no clock of its own: its one object is [0, the note's duration), the window the plan states.
      const isNote = s.track === 'NOTE';
      const start = isNote ? 0 : num(s.clock_start_ms);
      const end = isNote ? Math.max(0, ...spans.map((x) => x.b)) : num(s.clock_end_ms);
      if (!(0 <= start && start < end)) throw new MixFailure('LENGTH_MISMATCH');
      const pieces: Piece[] = [];
      for (const span of spans) {
        const a = Math.max(span.a, start);
        const b = Math.min(span.b, end);
        if (a >= b) continue;
        const cut = clip({ from: (a - start) * spm, to: (b - start) * spm, at: (shift + timeline.fileMs(a)) * spm }, totalSamples);
        if (cut !== null) pieces.push(cut);
      }
      if (pieces.length === 0) continue;
      sources.push({
        storageKey: s.storage_key, track: s.track, contentType: s.content_type, byteSize: num(s.byte_size),
        expectedSamples: (end - start) * spm,
        toleranceSamples: (isNote ? NOTE_TOLERANCE_MS : SEGMENT_TOLERANCE_MS) * spm,
        pieces: pieces.sort((x, y) => x.at - y.at),
      });
    }
  }
  return {
    ownerKind: 'REPLAY_EXPORT', format: EXPORT_AUDIO, generation: num(job.generation), storageKey: job.storage_key, expectedMs,
    totalSamples, sources: sources.sort((x, y) => x.pieces[0]!.at - y.pieces[0]!.at),
  };
}
