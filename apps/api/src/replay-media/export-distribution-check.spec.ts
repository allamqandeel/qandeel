import { createHash } from 'node:crypto';
import { fingerprintExportPart, FingerprintError, PublishCheckError, PublishedVideoCheck, type ExpectedExport } from './export-audio-fingerprint';
import { readBoxes } from './export-mp4';
import { CHRM_CODES, sanitizeFileHeadInPlace, sanitizedLayout, SanitizationError, validateSanitizedMovie } from './export-sanitization';

/**
 * S8B-07 CP2-B (contract v0.2 FINAL §5 – §7; 0207 B) — the three pure modules on synthetic ISO BMFF files built here, byte
 * for byte: the export part's audio fingerprint, the V1 sanitization rewrite, and the streamed check of a published video
 * (Android's P = 0 layout and iOS's P = 1 pre-roll). The real HONOR file's proof is the device evidence, not this spec.
 */
const u8 = (n: number) => Buffer.from([n & 0xff]);
const u16 = (n: number) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };
const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const i32 = (n: number) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const zeros = (n: number) => Buffer.alloc(n);
const box = (type: string, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(8 + body.length), Buffer.from(type, 'latin1'), body]);
};
const full = (type: string, version: number, flags: number, ...parts: Buffer[]) => box(type, u8(version), Buffer.from([(flags >> 16) & 0xff, (flags >> 8) & 0xff, flags & 0xff]), ...parts);
const MATRIX = Buffer.concat([u32(0x00010000), u32(0), u32(0), u32(0), u32(0x00010000), u32(0), u32(0), u32(0), u32(0x40000000)]);
const lang = (code: string) => u16([...code].reduce((v, c) => (v << 5) | (c.charCodeAt(0) - 0x60), 0));
const ASC_48K_MONO = Buffer.from([0x11, 0x88]);

interface TrackSpec {
  readonly kind: 'vide' | 'soun';
  readonly timescale: number;
  readonly deltas: readonly number[];
  readonly sizes: readonly number[];
  /** The one chunk's offset is patched in once the layout is known. */
  readonly mediaTime?: number;
  readonly asc?: Buffer;
  readonly avc?: { profile: number; level: number };
  readonly width?: number;
  readonly height?: number;
  /** AVAssetWriter's `chrm` inside avc1: its payload length (2 is the real box), or its exact payload bytes. */
  readonly chrm?: number | Buffer;
}
interface Dirty { readonly times?: boolean; readonly names?: boolean; readonly language?: string; readonly udta?: boolean; readonly ascii0Free?: boolean }

function trak(id: number, t: TrackSpec, dirty: Dirty, chunkOffset: number): Buffer {
  const time = dirty.times ? 0x5f000000 : 0;
  const duration = t.deltas.reduce((a, b) => a + b, 0);
  const tkhd = full('tkhd', 0, 7, u32(time), u32(time), u32(id), zeros(4), u32(duration), zeros(8), u16(0), u16(0), u16(t.kind === 'soun' ? 0x0100 : 0), zeros(2),
    MATRIX, u32((t.width ?? 0) << 16), u32((t.height ?? 0) << 16));
  const edts = t.mediaTime === undefined ? Buffer.alloc(0) : box('edts', full('elst', 0, 0, u32(1), u32(duration), i32(t.mediaTime), u32(0x00010000)));
  const mdhd = full('mdhd', 0, 0, u32(time), u32(time), u32(t.timescale), u32(duration), lang(dirty.language ?? 'und'), u16(0));
  const name = dirty.names ? (t.kind === 'vide' ? 'Core Media Video' : 'Core Media Audio') : (t.kind === 'vide' ? 'VideoHandler' : 'SoundHandler');
  const hdlr = full('hdlr', 0, 0, u32(0), Buffer.from(t.kind, 'latin1'), zeros(12), Buffer.from(`${name}\0`, 'latin1'));
  const mhd = t.kind === 'vide' ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4));
  const dinf = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1)));
  let entry: Buffer;
  if (t.kind === 'vide') {
    const avc = t.avc ?? { profile: 77, level: 40 };
    entry = box('avc1', zeros(6), u16(1), zeros(16), u16(t.width ?? 720), u16(t.height ?? 1280), u32(0x00480000), u32(0x00480000), zeros(4), u16(1),
      zeros(32), u16(0x18), u16(0xffff), box('avcC', Buffer.from([1, avc.profile, 0x40, avc.level, 0xff, 0xe0, 0])),
      t.chrm === undefined ? Buffer.alloc(0) : box('chrm', typeof t.chrm === 'number' ? zeros(t.chrm) : t.chrm));
  } else {
    const asc = t.asc ?? ASC_48K_MONO;
    const dsi = Buffer.concat([u8(0x05), u8(asc.length), asc]);
    const dcd = Buffer.concat([u8(0x40), u8(0x15), zeros(3), u32(64000), u32(64000), dsi]);
    const es = Buffer.concat([u16(1), u8(0), u8(0x04), u8(dcd.length), dcd, u8(0x06), u8(1), u8(2)]);
    const esds = full('esds', 0, 0, u8(0x03), u8(es.length), es);
    entry = box('mp4a', zeros(6), u16(1), u16(0), u16(0), zeros(4), u16(1), u16(16), u16(0), u16(0), u32(48000 << 16), esds);
  }
  const stsd = full('stsd', 0, 0, u32(1), entry);
  const runs: Array<[number, number]> = [];
  for (const d of t.deltas) {
    const last = runs.at(-1);
    if (last && last[1] === d) last[0] += 1;
    else runs.push([1, d]);
  }
  const stts = full('stts', 0, 0, u32(runs.length), ...runs.flatMap(([n, d]) => [u32(n), u32(d)]));
  const stsz = full('stsz', 0, 0, u32(0), u32(t.sizes.length), ...t.sizes.map(u32));
  const stsc = full('stsc', 0, 0, u32(1), u32(1), u32(t.sizes.length), u32(1));
  const stco = full('stco', 0, 0, u32(1), u32(chunkOffset));
  const stbl = box('stbl', stsd, stts, stsz, stsc, stco);
  const udta = dirty.udta ? box('udta', box('©too', Buffer.from('Lavf61.7.100', 'latin1'))) : Buffer.alloc(0);
  return box('trak', tkhd, edts, box('mdia', mdhd, hdlr, box('minf', mhd, dinf, stbl)), udta);
}

/** ftyp, a reserved free, moov, then mdat with each track's samples as one chunk, in track order. */
function movie(tracks: readonly TrackSpec[], payloads: readonly Buffer[][], dirty: Dirty = {}, { moovLast = false } = {}): Buffer {
  const ftyp = box('ftyp', Buffer.from('isom', 'latin1'), u32(0x200), Buffer.from('isommp42', 'latin1'));
  const free = box('free', dirty.ascii0Free ? Buffer.alloc(64, 0x30) : zeros(64));
  const build = (offsets: number[]) => {
    const time = dirty.times ? 0x5f000000 : 0;
    const mvhd = full('mvhd', 0, 0, u32(time), u32(time), u32(1000), u32(3000), u32(0x00010000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1));
    const udta = dirty.udta ? box('udta', box('meta', zeros(12))) : Buffer.alloc(0);
    return box('moov', mvhd, ...tracks.map((t, i) => trak(i + 1, t, dirty, offsets[i]!)), udta);
  };
  const mdatBody = Buffer.concat(payloads.flatMap((p) => p));
  const sizeOf = (p: Buffer[]) => p.reduce((n, x) => n + x.length, 0);
  const moovSize = build(tracks.map(() => 0)).length;
  const mdatStart = moovLast ? ftyp.length + free.length : ftyp.length + free.length + moovSize;
  const offsets: number[] = [];
  let at = mdatStart + 8;
  for (const p of payloads) {
    offsets.push(at);
    at += sizeOf(p);
  }
  const moov = build(offsets);
  const mdat = box('mdat', mdatBody);
  return moovLast ? Buffer.concat([ftyp, free, mdat, moov]) : Buffer.concat([ftyp, free, moov, mdat]);
}

/** A unit of AAC payload, deterministic per index (the bytes only need to be stable). */
const aacUnit = (i: number) => createHash('sha256').update(`unit-${i}`).digest().subarray(0, 12 + (i % 7));
const frame = (i: number) => createHash('sha256').update(`frame-${i}`).digest();

/** The server's export part: AAC-LC 48 kHz mono, `delay` samples of priming in the edit list, `units` units in all. */
function audioPart(units: readonly Buffer[], delay = 1024, lastDelta = 1024): Buffer {
  const deltas = units.map((_, i) => (i === units.length - 1 ? lastDelta : 1024));
  return movie([{ kind: 'soun', timescale: 48000, deltas, sizes: units.map((u) => u.length), mediaTime: delay }], [[...units]]);
}

const sha = (b: Buffer) => `sha256:${createHash('sha256').update(b).digest('hex')}`;

/** A published video of `presentationMs`: 30 fps + the 60-frame hold, then the audio units (with `preroll` carried). */
function video(presentationMs: number, audio: readonly Buffer[], preroll: number, dirty: Dirty = {},
  over: { frames?: number; avc?: { profile: number; level: number }; asc?: Buffer; moovLast?: boolean } = {}): Buffer {
  const frames = over.frames ?? Math.round((presentationMs * 30) / 1000) + 60;
  const v = Array.from({ length: frames }, (_, i) => frame(i));
  const tracks: TrackSpec[] = [
    { kind: 'vide', timescale: 15360, deltas: v.map(() => 512), sizes: v.map((f) => f.length), mediaTime: 0, width: 720, height: 1280, avc: over.avc },
    { kind: 'soun', timescale: 48000, deltas: audio.map(() => 1024), sizes: audio.map((u) => u.length), mediaTime: preroll * 1024, asc: over.asc },
  ];
  return movie(tracks, [v, [...audio]], dirty, { moovLast: over.moovLast });
}

function streamed(file: Buffer, expected: ExpectedExport, chunk = 997) {
  const check = new PublishedVideoCheck(expected);
  for (let at = 0; at < file.length; at += chunk) check.write(file.subarray(at, Math.min(file.length, at + chunk)));
  return check.finish();
}
const refusalOf = (work: () => unknown): string | null => {
  try {
    work();
    return null;
  } catch (error) {
    if (error instanceof PublishCheckError || error instanceof SanitizationError || error instanceof FingerprintError) {
      return 'refusal' in error ? (error as { refusal: string }).refusal : (error as FingerprintError).message;
    }
    throw error;
  }
};

// A 3000 ms one-part Replay: 144 000 samples, 141 kept units (the last covers the end), one priming unit.
const UNITS = Array.from({ length: 142 }, (_, i) => aacUnit(i));
const PART = audioPart(UNITS);
const FP = fingerprintExportPart(PART, { lengthMs: 3000, first: true, last: true });
const expectedFor = (file: Buffer): ExpectedExport => ({
  presentationMs: 3000, byteSize: file.length, sha256: sha(file),
  parts: [{ startMs: 0, lengthMs: 3000, keptUnits: FP.keptUnits, keptDigest: FP.keptDigest, ascDigest: FP.ascDigest, prerollUnits: FP.prerollUnits, prerollDigest: FP.prerollDigest }],
});

describe('S8B-07 CP2-B: the export part\'s audio fingerprint (0207 B)', () => {
  it('counts the kept units on the presentation clock, digests them and part 1\'s priming, from the file as encoded', () => {
    expect(FP.keptUnits).toBe(141);
    expect(FP.prerollUnits).toBe(1);
    expect(FP.prerollDigest).toMatch(/^sha256:[0-9a-f]{64}$/u);
    expect(FP.ascDigest).toBe(sha(ASC_48K_MONO));
    const later = fingerprintExportPart(PART, { lengthMs: 3000, first: false, last: true });
    expect([later.keptUnits, later.keptDigest, later.prerollUnits, later.prerollDigest]).toEqual([141, FP.keptDigest, 0, null]);
  });

  it('a part before the last ends on the 64 ms grid exactly; anything else is refused', () => {
    // 2048 ms = 98 304 samples = 96 units; the encoder's trailing units past the cut are not the part's.
    const units = Array.from({ length: 1 + 96 + 2 }, (_, i) => aacUnit(i));
    expect(fingerprintExportPart(audioPart(units), { lengthMs: 2048, first: true, last: false }).keptUnits).toBe(96);
    expect(refusalOf(() => fingerprintExportPart(audioPart(units.slice(0, 90)), { lengthMs: 2048, first: true, last: false }))).toMatch(/PART_LENGTH/u);
    expect(refusalOf(() => fingerprintExportPart(PART, { lengthMs: 4000, first: true, last: true }))).toMatch(/PART_LENGTH/u);
    expect(refusalOf(() => fingerprintExportPart(audioPart(UNITS, 512), { lengthMs: 3000, first: true, last: true }))).toMatch(/DELAY_NOT_UNIT_ALIGNED/u);
    expect(refusalOf(() => fingerprintExportPart(Buffer.from('not an mp4 at all'), { lengthMs: 3000, first: true, last: true }))).not.toBeNull();
  });
});

describe('S8B-07 CP2-B: the streamed check of a published video (0207 D, annex B)', () => {
  const android = video(3000, UNITS.slice(1), 0);
  const ios = video(3000, UNITS, 1);

  it('accepts the export exactly — Android (P = 0) and iOS (P = 1, the priming carried and trimmed) — in any chunking', () => {
    for (const chunk of [1, 7, 997, 65_536, android.length]) {
      expect(streamed(android, expectedFor(android), chunk)).toEqual({ sha256: sha(android), byteSize: android.length, videoFrames: 150, audioUnits: 141, preroll: 0 });
    }
    expect(streamed(ios, expectedFor(ios), 333)).toMatchObject({ audioUnits: 142, preroll: 1 });
  });

  it('refuses a file that is not the export: size, digest, the audio, its config, the video\'s format and timing, the layout', () => {
    const e = expectedFor(android);
    expect(refusalOf(() => streamed(android, { ...e, byteSize: e.byteSize + 1 }))).toBe('SIZE');
    expect(refusalOf(() => streamed(android, { ...e, sha256: sha(Buffer.from('x')) }))).toBe('DIGEST');
    const swapped = video(3000, [...UNITS.slice(1, 70), aacUnit(999), ...UNITS.slice(71)], 0);
    expect(refusalOf(() => streamed(swapped, expectedFor(swapped)))).toBe('AUDIO_MISMATCH');
    const short = video(3000, UNITS.slice(1, 141), 0);
    expect(refusalOf(() => streamed(short, expectedFor(short)))).toBe('AUDIO_MISMATCH');
    const stereo = video(3000, UNITS.slice(1), 0, {}, { asc: Buffer.from([0x11, 0x90]) });
    expect(refusalOf(() => streamed(stereo, expectedFor(stereo)))).toBe('AUDIO_FORMAT');
    const high = video(3000, UNITS.slice(1), 0, {}, { avc: { profile: 100, level: 40 } });
    expect(refusalOf(() => streamed(high, expectedFor(high)))).toBe('VIDEO_FORMAT');
    const frames = video(3000, UNITS.slice(1), 0, {}, { frames: 149 });
    expect(refusalOf(() => streamed(frames, expectedFor(frames)))).toBe('VIDEO_TIMING');
    const wrongPreroll = video(3000, [aacUnit(500), ...UNITS.slice(1)], 1);
    expect(refusalOf(() => streamed(wrongPreroll, expectedFor(wrongPreroll)))).toBe('AUDIO_MISMATCH');
    const late = video(3000, UNITS.slice(1), 0, {}, { moovLast: true });
    expect(refusalOf(() => streamed(late, expectedFor(late)))).toBe('NOT_FASTSTART');
  });

  it('refuses an unsanitized header: times, handler names, language, metadata boxes, a non-zero reserved free', () => {
    for (const dirty of [{ times: true }, { names: true }, { language: 'eng' }, { udta: true }, { ascii0Free: true }] as Dirty[]) {
      const file = video(3000, UNITS.slice(1), 0, dirty);
      expect(refusalOf(() => streamed(file, expectedFor(file)))).toBe('SANITIZATION');
    }
  });
});

describe('S8B-07 CP2-B: QANDEEL_REPLAY_EXPORT_SANITIZATION_V1, the in-place rewrite (P-3)', () => {
  it('makes a dirty file the check accepts, at the same size, with every byte from mdat on untouched', () => {
    const dirty = video(3000, UNITS.slice(1), 0, { times: true, names: true, language: 'eng', udta: true, ascii0Free: true });
    const clean = Buffer.from(dirty);
    const layout = sanitizeFileHeadInPlace(clean, clean.length);
    expect(clean.length).toBe(dirty.length);
    expect(clean.subarray(layout.mdat.start).equals(dirty.subarray(layout.mdat.start))).toBe(true);
    expect(clean.subarray(0, layout.mdat.start).equals(dirty.subarray(0, layout.mdat.start))).toBe(false);
    expect(streamed(clean, expectedFor(clean))).toMatchObject({ audioUnits: 141, preroll: 0 });
    // Idempotent: a sanitized file is left byte for byte as it is.
    const again = Buffer.from(clean);
    sanitizeFileHeadInPlace(again, again.length);
    expect(again.equals(clean)).toBe(true);
  });

  it('refuses what it may not guess at: moov after mdat, an unknown box inside the sample table', () => {
    const late = video(3000, UNITS.slice(1), 0, {}, { moovLast: true });
    expect(refusalOf(() => sanitizedLayout(late, late.length))).toBe('NOT_FASTSTART');
    const file = video(3000, UNITS.slice(1), 0);
    const at = file.indexOf(Buffer.from('stco', 'latin1'));
    const odd = Buffer.from(file);
    odd.write('xxxx', at, 'latin1');
    expect(refusalOf(() => sanitizeFileHeadInPlace(odd, odd.length))).not.toBeNull();
  });
});

describe("S8B-07 CP2-B: the phones' sanitizers are this rewrite (ExportSanitizerTest.kt / ExportSanitizerTests.swift)", () => {
  it("the shared dirty fixture is the builder's, and its rewrite has the digest both native tests assert", () => {
    const units = Array.from({ length: 4 }, (_, i) => aacUnit(i));
    const dirty = video(100, units, 0, { times: true, names: true, language: 'eng', udta: true, ascii0Free: true }, { frames: 4 });
    expect(dirty.toString('base64')).toBe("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");
    const clean = Buffer.from(dirty);
    expect(sanitizeFileHeadInPlace(clean, clean.length).mdat.start).toBe(1310);
    expect(sha(clean)).toBe('sha256:9f3dee61ed519a4624014c07a648f8c9fb9596dc8083d57a1f7d7b4c78921b2c');
  });
});

describe('S8B-07 CP2-B: the AVAssetWriter chroma location (avc1/chrm, the macOS-host writer test 2026-11-30)', () => {
  const withChrm = (n: number | Buffer) => movie([{ kind: 'vide', timescale: 15360, deltas: [512, 512], sizes: [32, 32], mediaTime: 0, width: 720, height: 1280, chrm: n }],
    [[frame(0), frame(1)]]);
  it('is kept at its exact ten bytes, and refused at any other size', () => {
    const ok = withChrm(2);
    expect(() => sanitizeFileHeadInPlace(Buffer.from(ok), ok.length)).not.toThrow();
    for (const n of [0, 3, 8]) {
      const odd = withChrm(n);
      expect(refusalOf(() => sanitizeFileHeadInPlace(Buffer.from(odd), odd.length))).toBe('UNKNOWN_BOX');
    }
  });

  // The Product Owner's D1 control (2026-11-30): its CONTENT too. Each of its two bytes must be a chroma-location code
  // (CHRM_CODES, the set the iOS test derives from CoreMedia); any other value is refused by the phone's rewrite AND by
  // the server's check of a file the phone sanitized, so nothing but a chroma location can ride in it.
  const serverCheck = (file: Buffer): string | null => {
    const layout = sanitizedLayout(file, file.length);
    const [moov] = readBoxes(file, layout.moov.start, layout.moov.start + layout.moov.size);
    return refusalOf(() => validateSanitizedMovie(file, moov!));
  };
  it('holds only chroma-location codes: every code pair is kept, every other byte value is refused on the phone and by the server', () => {
    expect(CHRM_CODES).toEqual([0, 1, 2, 3, 4, 5]);
    for (const top of CHRM_CODES) for (const bottom of CHRM_CODES) {
      const ok = Buffer.from(withChrm(Buffer.from([top, bottom])));
      expect(() => sanitizeFileHeadInPlace(ok, ok.length)).not.toThrow();
      expect(serverCheck(ok)).toBeNull();
    }
    for (const bad of [[6, 0], [0, 7], [8, 0], [0, 8], [0, 0xff], [0xff, 0xff], [0x51, 0x41], [0x80, 0x01], [1, 0x7f]]) {
      const odd = withChrm(Buffer.from(bad));
      expect(refusalOf(() => sanitizeFileHeadInPlace(Buffer.from(odd), odd.length))).toBe('UNKNOWN_BOX');
      // A file whose chrm was changed after the phone's rewrite: the server refuses it too.
      const rewritten = Buffer.from(withChrm(Buffer.from([1, 1])));
      sanitizeFileHeadInPlace(rewritten, rewritten.length);
      const at = rewritten.indexOf(Buffer.from('chrm', 'latin1'));
      rewritten[at + 4] = bad[0]!; rewritten[at + 5] = bad[1]!;
      expect(serverCheck(rewritten)).toBe('UNKNOWN_BOX');
    }
  });
});
