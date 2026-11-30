import {
  EXPORT_LEAD_MS_CEIL, EXPORT_LEAD_SAMPLES, EXPORT_SAMPLES_PER_MS, EXPORT_TAIL_MS_CEIL, EXPORT_TAIL_SAMPLES, planExportMix, type ExportJobRow,
} from './transient-export-plan';
import type { MixPlan } from './transient-mix-plan';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { editListStart } from './replay-ffmpeg';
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
/** The JOB row: the part [from, to) and the presentation's end (17000 ms here). */
const job = (from: number, to: number, end = 17000) => row({
  entry: 'JOB', run_ordinal: 1, storage_key: out, generation: 1, expected_duration_ms: to - from, offset_ms: end, clock_start_ms: from, clock_end_ms: to,
});
const L = EXPORT_LEAD_SAMPLES;
const T = EXPORT_TAIL_SAMPLES;

describe('one part: every run at its presentation start, the pauses and the reading time silent', () => {
  const plan = planExportMix([job(0, 17000), ...RUN1, ...RUN2]);

  it('is the video audio format (Q-1 / Q-2), never the playback one', () => {
    expect(plan.ownerKind).toBe('REPLAY_EXPORT');
    expect(plan.format).toEqual({ rate: 48_000, bitrate: '96k' });
    expect(plan.format).toBe(EXPORT_AUDIO);
    expect(plan.totalSamples).toBe(17000 * 48);
    expect(plan.leadSamples).toBe(0); // one part: no cut, so no lead and no tail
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
  it('the last part, of run 2 alone, holds run 2 at its offset inside the part, after the part lead and with no tail', () => {
    const plan = planExportMix([job(14976, 17000), ...RUN2]);
    expect(plan.leadSamples).toBe(L);
    expect(plan.totalSamples).toBe(L + (17000 - 14976) * S);
    expect(plan.sources.map((s) => s.pieces)).toEqual([[{ from: 500 * S, to: 2500 * S, at: L + 24 * S }]]);
  });

  it('a piece across a cut is split exactly, and each encoder also runs on through the other side of the cut', () => {
    // The first part: no lead; its tail holds the next unit's REAL sound (never silence), which the phone then drops.
    const first = planExportMix([job(0, 1000), ...RUN1]);
    expect([first.leadSamples, first.totalSamples]).toEqual([0, 1000 * S + T]);
    expect(first.sources.map((s) => [s.storageKey, s.pieces])).toEqual([[key(1), [{ from: 1000 * S, to: 2000 * S + T, at: 0 }]]]);
    // The next part: its lead holds the sound before the cut (stated as encoder delay, never heard), then its own span.
    const next = planExportMix([job(1000, 17000), ...RUN1, ...RUN2]);
    expect([next.leadSamples, next.totalSamples]).toEqual([L, L + 16000 * S]);
    expect(next.sources.find((s) => s.storageKey === key(1))!.pieces).toEqual([{ from: 2000 * S - L, to: 3000 * S, at: 0 }]);
    expect(next.sources.find((s) => s.storageKey === key(2))!.pieces).toEqual([{ from: 500 * S, to: 3000 * S, at: L + 500 * S }]);
  });

  // The PO's acceptance of CP-β.3 (2026-11-29): a cut that finds no silence (the grid alone, through sound) loses, repeats
  // and inserts nothing. What the phone keeps of each part (after the lead, before the tail) is, sample for sample, what one
  // part of the whole presentation places there, at every cut of the 64 ms grid, through speech or not.
  it('at any cut on the grid, the kept samples of the parts are the presentation exactly, end to end', () => {
    const whole = placements(planExportMix([job(0, 17000), ...RUN1, ...RUN2]), 0, 0, 17000 * S);
    for (const cut of [64, 1024, 2496, 4992, 9984, 15040, 16960]) {
      const a = planExportMix([job(0, cut), ...rowsReaching(0, cut)]);
      const b = planExportMix([job(cut, 17000), ...rowsReaching(cut, 17000)]);
      const kept = new Map([...placements(a, 0, 0, cut * S), ...placements(b, cut * S, L, (17000 - cut) * S)]);
      expect([cut, kept.size]).toEqual([cut, whole.size]);
      for (const [at, sample] of whole) expect([cut, at, kept.get(at)]).toEqual([cut, at, sample]);
    }
  });

  it('three parts: the middle one has both a lead and a tail; only the last has no tail', () => {
    const middle = planExportMix([job(4992, 9984), ...RUN1]);
    expect([middle.leadSamples, middle.totalSamples]).toEqual([L, L + (9984 - 4992) * S + T]);
    const last = planExportMix([job(9984, 17000), ...RUN2]);
    expect([last.leadSamples, last.totalSamples]).toEqual([L, L + (17000 - 9984) * S]);
    // A JOB row that names no presentation end, or an end before the part's, is never mixed.
    expect(() => planExportMix([{ ...job(0, 17000), offset_ms: null }, ...RUN1])).toThrow(new MixFailure('DECODE_FAILED'));
    expect(() => planExportMix([job(0, 17000, 16000), ...RUN1])).toThrow(new MixFailure('LENGTH_MISMATCH'));
  });

  it('the database reads exactly the runs reaching into the encoded span (0206 F: 86 ms before, 22 ms after)', () => {
    expect([EXPORT_LEAD_MS_CEIL, EXPORT_TAIL_MS_CEIL]).toEqual([86, 22]);
    // Run 2 starts at 15000: a part ending 21 ms before it encodes its first sound in its tail; 22 ms before, nothing of it.
    const tailInto = planExportMix([job(14000, 14979), ...RUN2]);
    expect(tailInto.sources.map((s) => s.pieces)).toEqual([[{ from: 500 * S, to: 500 * S + (T - 21 * S), at: L + 1000 * S }]]);
    expect(() => planExportMix([job(14000, 14978), ...RUN2])).toThrow(new MixFailure('DECODE_FAILED'));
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

describe('the stated delay is read from the file, never assumed (editListStart)', () => {
  const box = (type: string, ...body: Buffer[]) => {
    const content = Buffer.concat(body);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(8 + content.length, 0);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, content]);
  };
  const elst = (version: number, mediaTimes: number[]) => {
    const head = Buffer.alloc(8);
    head.writeUInt8(version, 0);
    head.writeUInt32BE(mediaTimes.length, 4);
    const entries = mediaTimes.map((t) => {
      const e = Buffer.alloc(version === 0 ? 12 : 20);
      if (version === 0) { e.writeUInt32BE(48_000, 0); e.writeInt32BE(t, 4); e.writeUInt32BE(0x10000, 8); }
      else { e.writeBigUInt64BE(48_000n, 0); e.writeBigInt64BE(BigInt(t), 8); e.writeUInt32BE(0x10000, 16); }
      return e;
    });
    return box('elst', head, ...entries);
  };
  const mp4 = (...traks: Buffer[]) => Buffer.concat([box('ftyp', Buffer.from('isom')), box('moov', box('mvhd', Buffer.alloc(4)), ...traks), box('mdat', Buffer.alloc(16))]);
  const trak = (e: Buffer | null) => box('trak', box('tkhd', Buffer.alloc(4)), ...(e ? [box('edts', e)] : []), box('mdia', Buffer.alloc(4)));
  const read = async (bytes: Buffer) => {
    const dir = mkdtempSync(join(tmpdir(), 'qandeel-elst-'));
    try {
      writeFileSync(join(dir, 'a.m4a'), bytes);
      return await editListStart(join(dir, 'a.m4a'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('reads the one edit of the one track (both box versions): the priming plus a part lead', async () => {
    expect(await read(mp4(trak(elst(0, [1024]))))).toBe(1024);
    expect(await read(mp4(trak(elst(0, [1024 + L]))))).toBe(5120);
    expect(await read(mp4(trak(elst(1, [1024 + L]))))).toBe(5120);
  });

  it('a file with no edit, two edits or two tracks states nothing usable', async () => {
    expect(await read(mp4(trak(null)))).toBeNull();
    expect(await read(mp4(trak(elst(0, [1024, 0]))))).toBeNull();
    expect(await read(mp4(trak(elst(0, [1024])), trak(elst(0, [1024]))))).toBeNull();
    expect(await read(Buffer.concat([box('ftyp', Buffer.from('isom')), box('mdat', Buffer.alloc(16))]))).toBeNull();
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

/** What one plan places at each presentation sample it KEEPS (lead and tail excluded), as 'source:sample' (the phone's view). */
function placements(plan: MixPlan, partStart: number, lead: number, kept: number): Map<number, string> {
  const map = new Map<number, string>();
  for (const source of plan.sources) {
    for (const piece of source.pieces) {
      for (let i = 0; i < piece.to - piece.from; i += 1) {
        const at = piece.at + i;
        if (at < lead || at >= lead + kept) continue;
        const where = partStart + at - lead;
        map.set(where, [map.get(where), `${source.storageKey}:${piece.from + i}`].filter(Boolean).join('+'));
      }
    }
  }
  return map;
}
/** The runs a part's read returns: those reaching into [from - 86, to + 22) ms of the presentation. */
function rowsReaching(from: number, to: number): ExportJobRow[] {
  const reaches = (offset: number, length: number) => offset < to + EXPORT_TAIL_MS_CEIL && offset + length > from - EXPORT_LEAD_MS_CEIL;
  return [...(reaches(0, 9500) ? RUN1 : []), ...(reaches(15000, 2000) ? RUN2 : [])];
}
