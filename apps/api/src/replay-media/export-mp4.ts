/**
 * S8B-07 CP2-B (contract v0.2 FINAL §5, §6) — the ISO BMFF reader the Replay pool needs, and nothing more: the box tree of a
 * movie header (`moov`), each track's handler, clock, edit list and sample tables, its sample entry (H.264 `avc1` /
 * AAC `mp4a`) and the AAC AudioSpecificConfig. Pure: bytes in, facts out; no I/O, no clock, no log.
 *
 * It reads exactly what the server's audio parts (ffmpeg, `EXPORT_AUDIO`) and the phone's video (Android's MediaMuxer,
 * iOS's AVAssetWriter) contain; anything it cannot read is refused (`Mp4Error`), never guessed. `meta` is never entered
 * (QuickTime's and ISO's differ, and the sanitization contract removes it whole).
 */
export class Mp4Error extends Error {
  constructor(readonly code: string) {
    super(`MP4_${code}`);
    this.name = 'Mp4Error';
  }
}

export interface Mp4Box {
  readonly type: string;
  /** The offset of the box's header in the bytes it was read from. */
  readonly start: number;
  readonly headerSize: number;
  readonly size: number;
  /** The payload's first byte (after the header; a full box's version/flags are payload). */
  readonly body: number;
  readonly children: readonly Mp4Box[] | null;
}

/** Plain containers (no payload of their own). `udta` is read as a container so its children can be named, never trusted. */
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'udta', 'mvex']);
/** VisualSampleEntry (78 bytes after the header) and AudioSampleEntry version 0 (28 bytes) carry child boxes after their fields. */
const VISUAL_ENTRY_FIELDS = 78;
const AUDIO_ENTRY_FIELDS = 28;
export const VISUAL_ENTRIES = new Set(['avc1']);
export const AUDIO_ENTRIES = new Set(['mp4a']);

export const u32 = (b: Buffer, at: number): number => b.readUInt32BE(at);
const u64 = (b: Buffer, at: number): number => {
  const hi = b.readUInt32BE(at);
  const lo = b.readUInt32BE(at + 4);
  const n = hi * 2 ** 32 + lo;
  if (!Number.isSafeInteger(n)) throw new Mp4Error('INTEGER_RANGE');
  return n;
};
export const fourcc = (b: Buffer, at: number): string => b.toString('latin1', at, at + 4);

/** One box header at `at`, bounded by `end`. A size of 0 ("to the end") is accepted only where `toEndAllowed`. */
export function boxAt(b: Buffer, at: number, end: number, toEndAllowed = false): { type: string; size: number; headerSize: number } {
  if (at + 8 > end) throw new Mp4Error('TRUNCATED');
  let size = u32(b, at);
  const type = fourcc(b, at + 4);
  let headerSize = 8;
  if (size === 1) {
    if (at + 16 > end) throw new Mp4Error('TRUNCATED');
    size = u64(b, at + 8);
    headerSize = 16;
  } else if (size === 0) {
    if (!toEndAllowed) throw new Mp4Error('BOX_SIZE');
    size = end - at;
  }
  if (size < headerSize || at + size > end) throw new Mp4Error('BOX_SIZE');
  return { type, size, headerSize };
}

/** The boxes of [from, to), recursively for containers, `stsd`, `dref` and the sample entries. */
export function readBoxes(b: Buffer, from: number, to: number, depth = 0): Mp4Box[] {
  if (depth > 12) throw new Mp4Error('DEPTH');
  const out: Mp4Box[] = [];
  let at = from;
  while (at < to) {
    const { type, size, headerSize } = boxAt(b, at, to);
    const body = at + headerSize;
    const endOf = at + size;
    let children: Mp4Box[] | null = null;
    if (CONTAINERS.has(type)) {
      children = readBoxes(b, body, endOf, depth + 1);
    } else if (type === 'stsd' || type === 'dref') {
      if (body + 8 > endOf) throw new Mp4Error('TRUNCATED');
      children = readBoxes(b, body + 8, endOf, depth + 1);
      if (children.length !== u32(b, body + 4)) throw new Mp4Error('ENTRY_COUNT');
    } else if (VISUAL_ENTRIES.has(type) || AUDIO_ENTRIES.has(type)) {
      const fields = VISUAL_ENTRIES.has(type) ? VISUAL_ENTRY_FIELDS : AUDIO_ENTRY_FIELDS;
      if (body + fields > endOf) throw new Mp4Error('TRUNCATED');
      // AudioSampleEntry version 1 / 2 (QuickTime) carry more fields: refused, never guessed.
      if (AUDIO_ENTRIES.has(type) && b.readUInt16BE(body + 8) !== 0) throw new Mp4Error('AUDIO_ENTRY_VERSION');
      children = readBoxes(b, body + fields, endOf, depth + 1);
    }
    out.push({ type, start: at, headerSize, size, body, children });
    at = endOf;
  }
  return out;
}

export const child = (box: Mp4Box, type: string): Mp4Box | undefined => box.children?.find((c) => c.type === type);
export const childrenOf = (box: Mp4Box, type: string): Mp4Box[] => (box.children ?? []).filter((c) => c.type === type);
export function need(box: Mp4Box | undefined, code: string): Mp4Box {
  if (box === undefined) throw new Mp4Error(code);
  return box;
}
/** Every box under `box` (itself included), depth first. */
export function* walk(box: Mp4Box): Generator<Mp4Box> {
  yield box;
  for (const c of box.children ?? []) yield* walk(c);
}

/** The top-level layout of a file whose bytes up to `known` are in `b` (the rest may be unread). */
export interface TopLevel {
  readonly boxes: ReadonlyArray<{ readonly type: string; readonly start: number; readonly size: number; readonly headerSize: number }>;
}
/** The top-level boxes, reading headers only; the last one may run past `b` (a streamed `mdat`). */
export function topLevel(b: Buffer, fileSize: number): TopLevel['boxes'] {
  const out: Array<{ type: string; start: number; size: number; headerSize: number }> = [];
  let at = 0;
  while (at < fileSize) {
    if (at + 8 > b.length) throw new Mp4Error('TRUNCATED');
    let size = u32(b, at);
    const type = fourcc(b, at + 4);
    let headerSize = 8;
    if (size === 1) {
      if (at + 16 > b.length) throw new Mp4Error('TRUNCATED');
      size = u64(b, at + 8);
      headerSize = 16;
    } else if (size === 0) {
      size = fileSize - at;
    }
    if (size < headerSize || at + size > fileSize) throw new Mp4Error('BOX_SIZE');
    out.push({ type, start: at, size, headerSize });
    at += size;
    if (at > b.length && at < fileSize) throw new Mp4Error('TRUNCATED');
  }
  return out;
}

export interface Mp4Edit {
  readonly segmentDuration: number;
  readonly mediaTime: number;
}

export interface Mp4Track {
  readonly trak: Mp4Box;
  readonly handler: string;
  readonly timescale: number;
  readonly mediaDuration: number;
  readonly edits: readonly Mp4Edit[];
  readonly entry: Mp4Box;
  readonly sampleSizes: readonly number[];
  readonly sampleOffsets: readonly number[];
  /** Each sample's decode time on the media clock (stts), and its duration. */
  readonly decodeTimes: readonly number[];
  readonly sampleDeltas: readonly number[];
}

export interface Mp4Movie {
  readonly moov: Mp4Box;
  readonly timescale: number;
  readonly duration: number;
  readonly tracks: readonly Mp4Track[];
}

const version = (b: Buffer, box: Mp4Box): number => b.readUInt8(box.body);

/** mvhd / tkhd / mdhd: the offsets of creation_time and modification_time, their width, and (mdhd) timescale/duration. */
export function timeFields(b: Buffer, box: Mp4Box): { creation: number; modification: number; width: 4 | 8 } {
  const v = version(b, box);
  if (v !== 0 && v !== 1) throw new Mp4Error('VERSION');
  const width = v === 1 ? 8 : 4;
  return { creation: box.body + 4, modification: box.body + 4 + width, width };
}

function clockOf(b: Buffer, box: Mp4Box): { timescale: number; duration: number } {
  const v = version(b, box);
  if (v === 1) return { timescale: u32(b, box.body + 20), duration: u64(b, box.body + 24) };
  if (v === 0) return { timescale: u32(b, box.body + 12), duration: u32(b, box.body + 16) };
  throw new Mp4Error('VERSION');
}

function editsOf(b: Buffer, trak: Mp4Box): Mp4Edit[] {
  const elst = trak.children?.find((c) => c.type === 'edts')?.children?.find((c) => c.type === 'elst');
  if (elst === undefined) return [];
  const v = version(b, elst);
  const n = u32(b, elst.body + 4);
  const width = v === 1 ? 20 : 12;
  if (elst.body + 8 + n * width > elst.start + elst.size) throw new Mp4Error('TRUNCATED');
  const out: Mp4Edit[] = [];
  for (let i = 0; i < n; i += 1) {
    const at = elst.body + 8 + i * width;
    if (v === 1) {
      out.push({ segmentDuration: u64(b, at), mediaTime: b.readBigInt64BE(at + 8) === -1n ? -1 : u64(b, at + 8) });
    } else {
      out.push({ segmentDuration: u32(b, at), mediaTime: b.readInt32BE(at + 4) });
    }
  }
  return out;
}

function tableEntries(b: Buffer, box: Mp4Box, width: number, from = 4): { n: number; at: number } {
  const n = u32(b, box.body + from);
  const at = box.body + from + 4;
  if (at + n * width > box.start + box.size) throw new Mp4Error('TRUNCATED');
  return { n, at };
}

/** One track's sample sizes, file offsets and decode times, from stsz / stz2-free tables, stsc, stco / co64 and stts. */
function samplesOf(b: Buffer, stbl: Mp4Box): Pick<Mp4Track, 'sampleSizes' | 'sampleOffsets' | 'decodeTimes' | 'sampleDeltas'> {
  const stsz = need(child(stbl, 'stsz'), 'NO_STSZ');
  const uniform = u32(b, stsz.body + 4);
  const count = u32(b, stsz.body + 8);
  const sizes: number[] = new Array(count);
  if (uniform !== 0) {
    sizes.fill(uniform);
  } else {
    if (stsz.body + 12 + count * 4 > stsz.start + stsz.size) throw new Mp4Error('TRUNCATED');
    for (let i = 0; i < count; i += 1) sizes[i] = u32(b, stsz.body + 12 + i * 4);
  }
  const stco = child(stbl, 'stco');
  const co64 = child(stbl, 'co64');
  if ((stco === undefined) === (co64 === undefined)) throw new Mp4Error('CHUNK_OFFSETS');
  const chunkTable = tableEntries(b, (stco ?? co64)!, stco ? 4 : 8);
  const chunks: number[] = [];
  for (let i = 0; i < chunkTable.n; i += 1) chunks.push(stco ? u32(b, chunkTable.at + i * 4) : u64(b, chunkTable.at + i * 8));
  const stsc = need(child(stbl, 'stsc'), 'NO_STSC');
  const sc = tableEntries(b, stsc, 12);
  const runs: Array<{ first: number; per: number }> = [];
  for (let i = 0; i < sc.n; i += 1) runs.push({ first: u32(b, sc.at + i * 12), per: u32(b, sc.at + i * 12 + 4) });
  const offsets: number[] = [];
  let sample = 0;
  for (let r = 0; r < runs.length; r += 1) {
    const firstChunk = runs[r]!.first;
    const lastChunk = r + 1 < runs.length ? runs[r + 1]!.first - 1 : chunks.length;
    if (firstChunk < 1 || lastChunk > chunks.length || (r > 0 && firstChunk <= runs[r - 1]!.first)) throw new Mp4Error('STSC');
    for (let c = firstChunk; c <= lastChunk; c += 1) {
      let at = chunks[c - 1]!;
      for (let k = 0; k < runs[r]!.per; k += 1) {
        if (sample >= count) throw new Mp4Error('STSC');
        offsets.push(at);
        at += sizes[sample]!;
        sample += 1;
      }
    }
  }
  if (sample !== count) throw new Mp4Error('STSC');
  const stts = need(child(stbl, 'stts'), 'NO_STTS');
  const tt = tableEntries(b, stts, 8);
  const times: number[] = [];
  const deltas: number[] = [];
  let t = 0;
  for (let i = 0; i < tt.n; i += 1) {
    const n = u32(b, tt.at + i * 8);
    const delta = u32(b, tt.at + i * 8 + 4);
    for (let k = 0; k < n; k += 1) {
      times.push(t);
      deltas.push(delta);
      t += delta;
    }
  }
  if (times.length !== count) throw new Mp4Error('STTS');
  return { sampleSizes: sizes, sampleOffsets: offsets, decodeTimes: times, sampleDeltas: deltas };
}

/** The movie of a `moov` whose bytes are in `b` (its tree already read, or read here). */
export function readMovie(b: Buffer, moov: Mp4Box): Mp4Movie {
  const mvhd = need(child(moov, 'mvhd'), 'NO_MVHD');
  const clock = clockOf(b, mvhd);
  const tracks: Mp4Track[] = [];
  for (const trak of childrenOf(moov, 'trak')) {
    const mdia = need(child(trak, 'mdia'), 'NO_MDIA');
    const mdhd = need(child(mdia, 'mdhd'), 'NO_MDHD');
    const hdlr = need(child(mdia, 'hdlr'), 'NO_HDLR');
    const stbl = need(child(need(child(mdia, 'minf'), 'NO_MINF'), 'stbl'), 'NO_STBL');
    const stsd = need(child(stbl, 'stsd'), 'NO_STSD');
    if ((stsd.children ?? []).length !== 1) throw new Mp4Error('SAMPLE_ENTRIES');
    const media = clockOf(b, mdhd);
    if (media.timescale <= 0) throw new Mp4Error('TIMESCALE');
    tracks.push({
      trak, handler: fourcc(b, hdlr.body + 8), timescale: media.timescale, mediaDuration: media.duration, edits: editsOf(b, trak),
      entry: stsd.children![0]!, ...samplesOf(b, stbl),
    });
  }
  return { moov, timescale: clock.timescale, duration: clock.duration, tracks };
}

/** A whole file held in memory (a server audio part, ≤ 25 MiB): its top level and its movie. */
export function readWholeFile(b: Buffer): { top: TopLevel['boxes']; movie: Mp4Movie } {
  const top = topLevel(b, b.length);
  const moovAt = top.find((x) => x.type === 'moov');
  if (moovAt === undefined) throw new Mp4Error('NO_MOOV');
  const [moov] = readBoxes(b, moovAt.start, moovAt.start + moovAt.size);
  return { top, movie: readMovie(b, moov!) };
}

/** An MPEG-4 descriptor's length (1 – 4 bytes, 7 bits each). */
function descriptorLength(b: Buffer, at: number, end: number): { length: number; next: number } {
  let length = 0;
  for (let i = 0; i < 4; i += 1) {
    if (at >= end) throw new Mp4Error('ESDS');
    const byte = b.readUInt8(at);
    at += 1;
    length = (length << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return { length, next: at };
  }
  throw new Mp4Error('ESDS');
}

export interface AacConfig {
  /** The AudioSpecificConfig bytes as stored. */
  readonly asc: Buffer;
  readonly objectType: number;
  readonly sampleRate: number;
  readonly channels: number;
}

const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

/** The `mp4a` entry's `esds` AudioSpecificConfig (ES_Descriptor → DecoderConfigDescriptor → DecoderSpecificInfo). */
export function aacConfigOf(b: Buffer, entry: Mp4Box): AacConfig {
  if (entry.type !== 'mp4a') throw new Mp4Error('NOT_AAC');
  const esds = need(child(entry, 'esds'), 'NO_ESDS');
  const end = esds.start + esds.size;
  let at = esds.body + 4;
  if (b.readUInt8(at) !== 0x03) throw new Mp4Error('ESDS');
  let d = descriptorLength(b, at + 1, end);
  at = d.next + 2; // ES_ID
  const flags = b.readUInt8(at);
  at += 1;
  if (flags & 0x80) at += 2;
  if (flags & 0x40) at += 1 + b.readUInt8(at);
  if (flags & 0x20) at += 2;
  if (b.readUInt8(at) !== 0x04) throw new Mp4Error('ESDS');
  d = descriptorLength(b, at + 1, end);
  at = d.next;
  if (b.readUInt8(at) !== 0x40) throw new Mp4Error('NOT_AAC');
  at += 13;
  if (b.readUInt8(at) !== 0x05) throw new Mp4Error('ESDS');
  d = descriptorLength(b, at + 1, end);
  if (d.length < 2 || d.next + d.length > end) throw new Mp4Error('ESDS');
  const asc = Buffer.from(b.subarray(d.next, d.next + d.length));
  const objectType = asc.readUInt8(0) >> 3;
  const rateIndex = ((asc.readUInt8(0) & 0x07) << 1) | (asc.readUInt8(1) >> 7);
  const channels = (asc.readUInt8(1) >> 3) & 0x0f;
  const sampleRate = AAC_RATES[rateIndex];
  if (sampleRate === undefined) throw new Mp4Error('ASC');
  return { asc, objectType, sampleRate, channels };
}

/** The `avc1` entry's `avcC` profile and level. */
export function avcProfileOf(b: Buffer, entry: Mp4Box): { profile: number; level: number } {
  if (entry.type !== 'avc1') throw new Mp4Error('NOT_AVC');
  const avcC = need(child(entry, 'avcC'), 'NO_AVCC');
  if (avcC.body + 4 > avcC.start + avcC.size) throw new Mp4Error('TRUNCATED');
  return { profile: b.readUInt8(avcC.body + 1), level: b.readUInt8(avcC.body + 3) };
}
