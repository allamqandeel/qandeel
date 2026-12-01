import {
  AUDIO_ENTRIES, Mp4Error, VISUAL_ENTRIES, child, fourcc, readBoxes, timeFields, topLevel, u32, walk, type Mp4Box,
} from './export-mp4';

/**
 * S8B-07 CP2-B (contract v0.2 FINAL §5; P-3) — `QANDEEL_REPLAY_EXPORT_SANITIZATION_V1`, the export's privacy sanitization,
 * as the server checks it (`validateSanitizedMovie`) and as a reference rewrite (`sanitizeMovieInPlace`, the same rules the
 * phones' native sanitizers apply; used by the proofs to make sanitized fixtures and to cross-check a phone's output).
 *
 * The rule is an ALLOW-LIST over the movie header. The rewrite is in place, at the same size: every byte it writes lies
 * before `mdat` (in `moov`, or a top-level `free` / `skip` payload, zeroed: Android's muxer pads its reserved `free`
 * with ASCII '0'), so `mdat`, every chunk offset and the file's length are untouched (no re-encoding, ever):
 *   - mvhd / tkhd / mdhd: creation_time and modification_time zeroed; the timescale, the duration and tkhd's matrix kept;
 *     mdhd's language `und`;
 *   - hdlr: handler_type kept; its name becomes the canonical `VideoHandler` / `SoundHandler` when the field holds it
 *     (NUL padded), otherwise empty (all NUL);
 *   - udta, meta and uuid (wherever they are, in moov, trak, mdia or minf) and any other box not on the list at a place
 *     where removal is allowed become `free` boxes of the same size, their payload zeroed;
 *   - anything unknown inside stbl, stsd or a sample entry is REFUSED (fail-closed): it is never guessed at.
 * Kept untouched: edts/elst, minf, vmhd / smhd, dinf/dref, the whole stbl (stsd with avc1/avcC/colr/pasp/btrt/chrm and
 * mp4a/esds, stts, ctts, stss, sdtp, cslg, stsz, stsc, stco/co64, sgpd/sbgp roll).
 */
export const SANITIZATION_CONTRACT_ID = 'QANDEEL_REPLAY_EXPORT_SANITIZATION_V1';
/** The movie header is read whole into memory: never more than this (the PO's resource guard, CP2-B §2 A). */
export const MOOV_MAX_BYTES = 16 * 1024 * 1024;
export const CANONICAL_HANDLER_NAMES: Readonly<Record<string, string>> = { vide: 'VideoHandler', soun: 'SoundHandler' };
/** ISO 639-2/T 'und', packed (5 bits a letter, each minus 0x60). */
export const MDHD_UND = ((('u'.charCodeAt(0) - 0x60) << 10) | (('n'.charCodeAt(0) - 0x60) << 5) | ('d'.charCodeAt(0) - 0x60));

const TOP_ALLOWED = new Set(['ftyp', 'moov', 'mdat', 'free', 'skip']);
const REMOVED = new Set(['udta', 'meta', 'uuid']);
/** Where each box may appear; a box absent from its parent's set is removed (moov, trak, mdia, minf) or refused. */
const ALLOWED: Readonly<Record<string, ReadonlySet<string>>> = {
  moov: new Set(['mvhd', 'trak', 'free', 'skip']),
  trak: new Set(['tkhd', 'edts', 'mdia', 'free', 'skip']),
  edts: new Set(['elst']),
  mdia: new Set(['mdhd', 'hdlr', 'minf', 'free', 'skip']),
  minf: new Set(['vmhd', 'smhd', 'dinf', 'stbl', 'free', 'skip']),
  dinf: new Set(['dref']),
  dref: new Set(['url ']),
  stbl: new Set(['stsd', 'stts', 'ctts', 'stss', 'sdtp', 'cslg', 'stsz', 'stsc', 'stco', 'co64', 'sgpd', 'sbgp']),
  stsd: new Set([...VISUAL_ENTRIES, ...AUDIO_ENTRIES]),
  // `chrm`: Apple's chroma sample location (two bytes, a decoding parameter, no metadata), written by AVAssetWriter
  // (the CP2-B macOS-host writer test, 2026-11-30); kept only at its exact size (CHRM_BYTES) and only when each of its two
  // bytes is a chroma-location code (CHRM_CODES, the Product Owner's D1 control), refused otherwise.
  avc1: new Set(['avcC', 'colr', 'pasp', 'btrt', 'fiel', 'clap', 'chrm']),
  mp4a: new Set(['esds', 'btrt', 'chan']),
};
/** A disallowed box under one of these is turned into `free`; under any other it refuses the file. */
const REMOVABLE_UNDER = new Set(['moov', 'trak', 'mdia', 'minf']);
/** `chrm` is an 8-byte header and one 16-bit field (GPAC's ChromaInfoBox), nothing more. */
export const CHRM_BYTES = 10;
/**
 * The chroma-location codes a `chrm` byte may hold: the six CoreMedia reads as a location of its own (Left, Center,
 * TopLeft, Top, BottomLeft, Bottom: H.273's chroma_sample_loc_type 0..5), as Apple's own parser decodes them (the iOS
 * writer test checks the set against CoreMedia on every run and fails if it differs). Tightened from 0..7 after that test's
 * first run (2026-11-30): CoreMedia gives 6 and 7 no location of their own. DV 4:2:0 (255) is refused too.
 */
export const CHRM_CODES: readonly number[] = [0, 1, 2, 3, 4, 5];
const chrmHolds = (b: Buffer, box: { start: number; size: number }): boolean =>
  box.size === CHRM_BYTES && CHRM_CODES.includes(b[box.start + 8]) && CHRM_CODES.includes(b[box.start + 9]);

export type SanitizationRefusal =
  | 'STRUCTURE' | 'NOT_FASTSTART' | 'MOOV_TOO_LARGE' | 'UNKNOWN_BOX' | 'METADATA_PRESENT' | 'TIMES_NOT_ZERO' | 'LANGUAGE'
  | 'HANDLER_NAME' | 'DATA_REFERENCE';

export class SanitizationError extends Error {
  constructor(readonly refusal: SanitizationRefusal) {
    super(`SANITIZATION_${refusal}`);
    this.name = 'SanitizationError';
  }
}

/** The file's top level, from its head: ftyp first, then free/skip, then ONE moov, then ONE mdat (faststart). */
export function sanitizedLayout(head: Buffer, fileSize: number): { moov: { start: number; size: number }; mdat: { start: number; size: number; headerSize: number } } {
  let boxes;
  try {
    boxes = topLevel(head, fileSize);
  } catch (error) {
    if (error instanceof Mp4Error && error.code === 'TRUNCATED') throw new SanitizationError('MOOV_TOO_LARGE');
    throw new SanitizationError('STRUCTURE');
  }
  if (boxes.length < 3 || boxes[0]!.type !== 'ftyp') throw new SanitizationError('STRUCTURE');
  for (const b of boxes) if (!TOP_ALLOWED.has(b.type)) throw new SanitizationError('METADATA_PRESENT');
  const moovs = boxes.filter((b) => b.type === 'moov');
  const mdats = boxes.filter((b) => b.type === 'mdat');
  if (moovs.length !== 1 || mdats.length !== 1) throw new SanitizationError('STRUCTURE');
  if (boxes.indexOf(moovs[0]!) > boxes.indexOf(mdats[0]!)) throw new SanitizationError('NOT_FASTSTART');
  if (moovs[0]!.size > MOOV_MAX_BYTES) throw new SanitizationError('MOOV_TOO_LARGE');
  return { moov: moovs[0]!, mdat: mdats[0]! };
}

function hdlrName(b: Buffer, hdlr: Mp4Box): { at: number; length: number } {
  // FullBox (4), pre_defined (4), handler_type (4), reserved (12), then the name to the box's end.
  const at = hdlr.body + 24;
  const length = hdlr.start + hdlr.size - at;
  if (length < 0) throw new SanitizationError('STRUCTURE');
  return { at, length };
}

function zeroTimes(b: Buffer, box: Mp4Box): void {
  const t = timeFields(b, box);
  b.fill(0, t.creation, t.creation + t.width);
  b.fill(0, t.modification, t.modification + t.width);
}
function timesAreZero(b: Buffer, box: Mp4Box): boolean {
  const t = timeFields(b, box);
  return b.subarray(t.creation, t.creation + t.width * 2).every((x) => x === 0);
}
function mdhdLanguageAt(b: Buffer, mdhd: Mp4Box): number {
  return mdhd.body + 4 + (b.readUInt8(mdhd.body) === 1 ? 28 : 16);
}

/** Turns one box into a `free` of the same size, payload zeroed (its 8- or 16-byte header kept as a header). */
function freeBox(b: Buffer, box: Mp4Box): void {
  b.write('free', box.start + 4, 'latin1');
  b.fill(0, box.start + box.headerSize, box.start + box.size);
}

/**
 * The reference rewrite of the movie header `b[moovStart, moovStart + moovSize)`, in place. Throws SanitizationError on
 * what it must refuse; never writes outside the header's bytes.
 */
export function sanitizeMovieInPlace(b: Buffer, moovStart: number, moovSize: number): void {
  if (moovSize > MOOV_MAX_BYTES) throw new SanitizationError('MOOV_TOO_LARGE');
  let moov: Mp4Box;
  try {
    [moov] = readBoxes(b, moovStart, moovStart + moovSize) as [Mp4Box];
  } catch {
    throw new SanitizationError('STRUCTURE');
  }
  if (moov.type !== 'moov') throw new SanitizationError('STRUCTURE');
  const visit = (box: Mp4Box, parent: Mp4Box | null): void => {
    if (parent !== null) {
      const allowed = ALLOWED[parent.type];
      if (allowed !== undefined && !allowed.has(box.type)) {
        if (REMOVED.has(box.type) || REMOVABLE_UNDER.has(parent.type)) {
          freeBox(b, box);
          return;
        }
        throw new SanitizationError('UNKNOWN_BOX');
      }
    }
    if (box.type === 'chrm' && !chrmHolds(b, box)) throw new SanitizationError('UNKNOWN_BOX');
    if (box.type === 'mvhd' || box.type === 'tkhd' || box.type === 'mdhd') zeroTimes(b, box);
    if (box.type === 'mdhd') b.writeUInt16BE(MDHD_UND, mdhdLanguageAt(b, box));
    if (box.type === 'hdlr') {
      const { at, length } = hdlrName(b, box);
      const name = CANONICAL_HANDLER_NAMES[fourcc(b, box.body + 8)];
      b.fill(0, at, at + length);
      if (name !== undefined && name.length + 1 <= length) b.write(name, at, 'latin1');
    }
    for (const c of box.children ?? []) visit(c, box);
  };
  visit(moov, null);
}

/**
 * The reference rewrite of a whole file head (`head` holds at least every byte before `mdat`'s payload): each top-level
 * `free` / `skip` payload zeroed, then the movie header (`sanitizeMovieInPlace`). Returns the layout it rewrote.
 */
export function sanitizeFileHeadInPlace(head: Buffer, fileSize: number): ReturnType<typeof sanitizedLayout> {
  const layout = sanitizedLayout(head, fileSize);
  let top;
  try {
    top = topLevel(head, fileSize);
  } catch {
    throw new SanitizationError('STRUCTURE');
  }
  for (const box of top) {
    if (box.start >= layout.mdat.start) break;
    if (box.type === 'free' || box.type === 'skip') head.fill(0, box.start + box.headerSize, box.start + box.size);
  }
  sanitizeMovieInPlace(head, layout.moov.start, layout.moov.size);
  return layout;
}

/** The server's check of a header the phone sanitized (a file whose top level `sanitizedLayout` already accepted). */
export function validateSanitizedMovie(b: Buffer, moov: Mp4Box): void {
  for (const box of walk(moov)) {
    if (REMOVED.has(box.type)) throw new SanitizationError('METADATA_PRESENT');
    for (const c of box.children ?? []) {
      const allowed = ALLOWED[box.type];
      if (allowed !== undefined && !allowed.has(c.type)) throw new SanitizationError(REMOVABLE_UNDER.has(box.type) ? 'METADATA_PRESENT' : 'UNKNOWN_BOX');
    }
    if ((box.type === 'mvhd' || box.type === 'tkhd' || box.type === 'mdhd') && !timesAreZero(b, box)) throw new SanitizationError('TIMES_NOT_ZERO');
    if (box.type === 'mdhd' && b.readUInt16BE(mdhdLanguageAt(b, box)) !== MDHD_UND) throw new SanitizationError('LANGUAGE');
    if (box.type === 'hdlr') {
      const { at, length } = hdlrName(b, box);
      const name = CANONICAL_HANDLER_NAMES[fourcc(b, box.body + 8)];
      const bytes = b.subarray(at, at + length);
      const nul = bytes.indexOf(0);
      const text = bytes.toString('latin1', 0, nul < 0 ? bytes.length : nul);
      if ((text !== '' && text !== name) || (nul >= 0 && bytes.subarray(nul).some((x) => x !== 0))) throw new SanitizationError('HANDLER_NAME');
    }
    if (box.type === 'url ' && (u32(b, box.body) & 0x00ffffff) !== 1) throw new SanitizationError('DATA_REFERENCE');
    if (box.type === 'chrm' && !chrmHolds(b, box)) throw new SanitizationError('UNKNOWN_BOX');
    if (box.type === 'free' || box.type === 'skip') {
      if (b.subarray(box.start + box.headerSize, box.start + box.size).some((x) => x !== 0)) throw new SanitizationError('METADATA_PRESENT');
    }
  }
  if (child(moov, 'mvhd') === undefined) throw new SanitizationError('STRUCTURE');
}
