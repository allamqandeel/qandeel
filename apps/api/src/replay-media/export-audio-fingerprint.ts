import { createHash, type Hash } from 'node:crypto';
import {
  Mp4Error, aacConfigOf, avcProfileOf, readBoxes, readMovie, readWholeFile, u32, type Mp4Movie, type Mp4Track,
} from './export-mp4';
import { MOOV_MAX_BYTES, SanitizationError, sanitizedLayout, validateSanitizedMovie } from './export-sanitization';

/**
 * S8B-07 CP2-B (contract v0.2 FINAL §6; P-4) — the export's audio fingerprint, and the published video's check against it.
 *
 * The phone muxes the server's AAC units as they are (CP2-A.2: never re-encoded). The units of a part that reach the video
 * are fixed by ONE rule, the phones' own (`AacPriming.kt` / `AacPriming.swift`): with the part's stated encoder delay D
 * (its edit list's media_time; a multiple of 1024 here, refused otherwise), unit i sits at local = i·1024 − D samples;
 *   - a unit at local < 0 is priming (dropped; iOS carries the FIRST part's priming as the track's pre-roll, its trim
 *     stated in the video's edit list);
 *   - for a part before the last, a unit with fewer than 512 samples of the part left (L − local < 512, L the part's
 *     length) is the encoder's trailing flush (dropped);
 *   - every other unit is kept, in order.
 * At each part's completion the worker records, from the file it just encoded (no decode), the kept units' count and
 * `sha256(‖ u32be(len) ‖ payload)`, the AudioSpecificConfig's digest and (part 1) the priming units' digest. That is all
 * the publish check needs: no part is kept, no audio is stored, nothing is re-encoded.
 *
 * The published video's check (`PublishedVideoCheck`) is streamed, in one pass over the bytes, with bounded memory (the
 * movie header, ≤ 16 MiB, and one AAC unit): the whole file's SHA-256 and size; the top level (faststart, nothing but
 * ftyp / free / moov / mdat); the V1 sanitization; exactly one H.264 Main@4.0 720 × 1280 30 fps track with
 * round(presentation × 30) + 60 frames (the closing hold) and one AAC-LC 48 kHz mono track; every sample inside mdat and
 * no two overlapping; the audio units in file order, every unit 1024 samples long but the last, the edit list stating
 * exactly the carried pre-roll (P ∈ {0, 1}: 0 on Android, 1 on iOS), and the units themselves equal to the fingerprint.
 */
export const AAC_UNIT = 1024;
export const EXPORT_RATE = 48_000;
export const EXPORT_FPS = 30;
export const CLOSING_HOLD_FRAMES = 60;
export const EXPORT_WIDTH = 720;
export const EXPORT_HEIGHT = 1280;
/** H.264 Main (77) at level 4.0 (40): the PO's Q-3. */
export const EXPORT_AVC = { profile: 77, level: 40 } as const;

const DIGEST = /^sha256:[0-9a-f]{64}$/u;
const digestOf = (h: Hash): string => `sha256:${h.digest('hex')}`;
const lengthPrefix = (n: number): Buffer => {
  const p = Buffer.alloc(4);
  p.writeUInt32BE(n, 0);
  return p;
};

export interface ExportPartFingerprint {
  readonly keptUnits: number;
  readonly keptDigest: string;
  readonly ascDigest: string;
  /** Part 1 only: the priming units the iOS writer carries as its pre-roll (their count and digest); null otherwise. */
  readonly prerollUnits: number;
  readonly prerollDigest: string | null;
}

export class FingerprintError extends Error {
  constructor(readonly code: string) {
    super(`FINGERPRINT_${code}`);
    this.name = 'FingerprintError';
  }
}

function audioTrack(movie: Mp4Movie): Mp4Track {
  const tracks = movie.tracks.filter((t) => t.handler === 'soun');
  if (tracks.length !== 1 || movie.tracks.length !== 1) throw new FingerprintError('NOT_ONE_AUDIO_TRACK');
  return tracks[0]!;
}

/**
 * The fingerprint of one server audio part (the whole file, as the worker encoded it). `lengthMs` is the part's length on
 * the presentation (0206's part end minus its start); `last` is whether it is the presentation's last part.
 */
export function fingerprintExportPart(file: Buffer, part: { readonly lengthMs: number; readonly first: boolean; readonly last: boolean }): ExportPartFingerprint {
  let movie: Mp4Movie;
  try {
    movie = readWholeFile(file).movie;
  } catch (error) {
    throw new FingerprintError(error instanceof Mp4Error ? error.code : 'UNREADABLE');
  }
  const track = audioTrack(movie);
  const config = aacConfigOf(file, track.entry);
  if (config.objectType !== 2 || config.sampleRate !== EXPORT_RATE || config.channels !== 1 || track.timescale !== EXPORT_RATE) {
    throw new FingerprintError('FORMAT');
  }
  if (track.edits.length !== 1 || track.edits[0]!.mediaTime < 0) throw new FingerprintError('NO_ENCODER_DELAY');
  const delay = track.edits[0]!.mediaTime;
  if (delay % AAC_UNIT !== 0) throw new FingerprintError('DELAY_NOT_UNIT_ALIGNED');
  if (track.sampleDeltas.slice(0, -1).some((d) => d !== AAC_UNIT)) throw new FingerprintError('UNIT_LENGTH');
  const lengthSamples = part.lengthMs * (EXPORT_RATE / 1000);
  const kept = createHash('sha256');
  const preroll = createHash('sha256');
  let keptUnits = 0;
  let prerollUnits = 0;
  for (let i = 0; i < track.sampleSizes.length; i += 1) {
    const local = i * AAC_UNIT - delay;
    const at = track.sampleOffsets[i]!;
    const size = track.sampleSizes[i]!;
    if (at + size > file.length) throw new FingerprintError('TRUNCATED');
    const unit = file.subarray(at, at + size);
    if (local < 0) {
      prerollUnits += 1;
      preroll.update(lengthPrefix(size)).update(unit);
      continue;
    }
    if (!part.last && lengthSamples - local < AAC_UNIT / 2) continue;
    keptUnits += 1;
    kept.update(lengthPrefix(size)).update(unit);
  }
  if (keptUnits === 0) throw new FingerprintError('EMPTY');
  // A part before the last ends on the 64 ms grid, so its kept units cover it exactly (0206 D).
  if (!part.last && keptUnits * AAC_UNIT !== lengthSamples) throw new FingerprintError('PART_LENGTH');
  if (part.last && (keptUnits * AAC_UNIT < lengthSamples || (keptUnits - 1) * AAC_UNIT >= lengthSamples)) throw new FingerprintError('PART_LENGTH');
  return {
    keptUnits, keptDigest: digestOf(kept), ascDigest: `sha256:${createHash('sha256').update(config.asc).digest('hex')}`,
    prerollUnits: part.first ? prerollUnits : 0, prerollDigest: part.first ? digestOf(preroll) : null,
  };
}

/** What the published video's audio must be: the parts in presentation order, as their fingerprints recorded them. */
export interface ExpectedExport {
  readonly presentationMs: number;
  readonly byteSize: number;
  readonly sha256: string;
  readonly parts: ReadonlyArray<{
    readonly startMs: number;
    readonly lengthMs: number;
    readonly keptUnits: number;
    readonly keptDigest: string;
    readonly ascDigest: string;
    readonly prerollUnits: number;
    readonly prerollDigest: string | null;
  }>;
}

export type PublishRefusal =
  | 'SIZE' | 'DIGEST' | 'STRUCTURE' | 'NOT_FASTSTART' | 'MOOV_TOO_LARGE' | 'SANITIZATION' | 'VIDEO_FORMAT' | 'VIDEO_TIMING'
  | 'AUDIO_FORMAT' | 'AUDIO_TIMING' | 'SAMPLE_LAYOUT' | 'AUDIO_MISMATCH';

export class PublishCheckError extends Error {
  constructor(readonly refusal: PublishRefusal) {
    super(`PUBLISH_${refusal}`);
    this.name = 'PublishCheckError';
  }
}

export interface PublishCheckFacts {
  readonly sha256: string;
  readonly byteSize: number;
  readonly videoFrames: number;
  readonly audioUnits: number;
  readonly preroll: number;
}

function validateExpected(expected: ExpectedExport): void {
  if (!Number.isSafeInteger(expected.byteSize) || expected.byteSize < 1 || !DIGEST.test(expected.sha256)) throw new PublishCheckError('SIZE');
  if (expected.parts.length === 0) throw new PublishCheckError('AUDIO_MISMATCH');
  let cursor = 0;
  for (const [i, p] of expected.parts.entries()) {
    if (p.startMs !== cursor || p.lengthMs <= 0 || p.keptUnits <= 0 || !DIGEST.test(p.keptDigest) || !DIGEST.test(p.ascDigest)) throw new PublishCheckError('AUDIO_MISMATCH');
    if (i === 0 ? p.prerollDigest === null || !DIGEST.test(p.prerollDigest) : p.prerollDigest !== null) throw new PublishCheckError('AUDIO_MISMATCH');
    if (p.ascDigest !== expected.parts[0]!.ascDigest) throw new PublishCheckError('AUDIO_MISMATCH');
    cursor += p.lengthMs;
  }
  if (cursor !== expected.presentationMs) throw new PublishCheckError('AUDIO_MISMATCH');
}

interface AudioPlanUnit {
  readonly at: number;
  readonly size: number;
  /** −1 for a carried pre-roll unit, otherwise the part's index. */
  readonly part: number;
}

/**
 * One streamed pass over a published video. `write` every chunk in order (it never holds more than the movie header and
 * one AAC unit), then `finish`. Any refusal throws PublishCheckError; nothing is retained after.
 */
export class PublishedVideoCheck {
  private readonly whole = createHash('sha256');
  private received = 0;
  private head: Buffer[] = [];
  private headBytes = 0;
  private plan: AudioPlanUnit[] | null = null;
  private next = 0;
  private unit: Buffer | null = null;
  private unitFill = 0;
  private readonly partHashes: Hash[];
  private readonly preroll = createHash('sha256');
  private readonly partUnits: number[];
  private prerollSeen = 0;
  private facts: { videoFrames: number; preroll: number } | null = null;

  constructor(private readonly expected: ExpectedExport) {
    validateExpected(expected);
    this.partHashes = expected.parts.map(() => createHash('sha256'));
    this.partUnits = expected.parts.map(() => 0);
  }

  write(chunk: Buffer): void {
    const base = this.received;
    this.received += chunk.length;
    if (this.received > this.expected.byteSize) throw new PublishCheckError('SIZE');
    this.whole.update(chunk);
    if (this.plan === null) {
      this.head.push(chunk);
      this.headBytes += chunk.length;
      this.tryHeader();
      if (this.plan === null) return;
      // The header was just read: feed the buffered bytes after it.
      const all = Buffer.concat(this.head, this.headBytes);
      this.head = [];
      this.feed(all, 0);
      return;
    }
    this.feed(chunk, base);
  }

  finish(): PublishCheckFacts {
    if (this.received !== this.expected.byteSize) throw new PublishCheckError('SIZE');
    const sha = digestOf(this.whole);
    if (sha !== this.expected.sha256) throw new PublishCheckError('DIGEST');
    if (this.plan === null || this.facts === null) throw new PublishCheckError('STRUCTURE');
    if (this.next !== this.plan.length) throw new PublishCheckError('SAMPLE_LAYOUT');
    for (const [i, p] of this.expected.parts.entries()) {
      if (this.partUnits[i] !== p.keptUnits || digestOf(this.partHashes[i]!) !== p.keptDigest) throw new PublishCheckError('AUDIO_MISMATCH');
    }
    if (this.facts.preroll > 0 && digestOf(this.preroll) !== this.expected.parts[0]!.prerollDigest) throw new PublishCheckError('AUDIO_MISMATCH');
    return { sha256: sha, byteSize: this.received, videoFrames: this.facts.videoFrames, audioUnits: this.plan.length, preroll: this.facts.preroll };
  }

  /** Once the bytes reach past the movie header: the structural checks and the audio plan. */
  private tryHeader(): void {
    const head = this.headBytes > MOOV_MAX_BYTES + 64 * 1024 ? null : Buffer.concat(this.head, this.headBytes);
    if (head === null) throw new PublishCheckError('MOOV_TOO_LARGE');
    let layout;
    try {
      layout = sanitizedLayout(head, this.expected.byteSize);
    } catch (error) {
      if (error instanceof SanitizationError && error.refusal === 'MOOV_TOO_LARGE' && this.headBytes <= MOOV_MAX_BYTES) return; // not enough yet
      throw new PublishCheckError(error instanceof SanitizationError
        ? (error.refusal === 'NOT_FASTSTART' ? 'NOT_FASTSTART' : error.refusal === 'MOOV_TOO_LARGE' ? 'MOOV_TOO_LARGE' : error.refusal === 'STRUCTURE' ? 'STRUCTURE' : 'SANITIZATION')
        : 'STRUCTURE');
    }
    if (head.length < layout.moov.start + layout.moov.size) {
      if (this.headBytes > MOOV_MAX_BYTES + 64 * 1024) throw new PublishCheckError('MOOV_TOO_LARGE');
      return;
    }
    // Nothing is hidden outside the header: every top-level free / skip before mdat is zeros.
    for (let at = 0; at < layout.mdat.start;) {
      const size = u32(head, at);
      const type = head.toString('latin1', at + 4, at + 8);
      if ((type === 'free' || type === 'skip') && head.subarray(at + 8, at + size).some((x) => x !== 0)) throw new PublishCheckError('SANITIZATION');
      at += size;
    }
    let movie: Mp4Movie;
    try {
      const [moov] = readBoxes(head, layout.moov.start, layout.moov.start + layout.moov.size);
      validateSanitizedMovie(head, moov!);
      movie = readMovie(head, moov!);
    } catch (error) {
      throw new PublishCheckError(error instanceof SanitizationError ? 'SANITIZATION' : 'STRUCTURE');
    }
    const mdatFrom = layout.mdat.start + layout.mdat.headerSize;
    const mdatTo = layout.mdat.start + layout.mdat.size;
    this.plan = this.planOf(head, movie, mdatFrom, mdatTo);
  }

  private planOf(head: Buffer, movie: Mp4Movie, mdatFrom: number, mdatTo: number): AudioPlanUnit[] {
    const video = movie.tracks.filter((t) => t.handler === 'vide');
    const audio = movie.tracks.filter((t) => t.handler === 'soun');
    if (movie.tracks.length !== 2 || video.length !== 1 || audio.length !== 1) throw new PublishCheckError('STRUCTURE');
    const v = video[0]!;
    const a = audio[0]!;
    // The video: H.264 Main@4.0, 720 × 1280, a constant 30 fps, the schedule's frame count, a sync first frame.
    try {
      const avc = avcProfileOf(head, v.entry);
      if (avc.profile !== EXPORT_AVC.profile || avc.level !== EXPORT_AVC.level) throw new PublishCheckError('VIDEO_FORMAT');
    } catch (error) {
      if (error instanceof PublishCheckError) throw error;
      throw new PublishCheckError('VIDEO_FORMAT');
    }
    const width = head.readUInt16BE(v.entry.body + 24);
    const height = head.readUInt16BE(v.entry.body + 26);
    if (width !== EXPORT_WIDTH || height !== EXPORT_HEIGHT) throw new PublishCheckError('VIDEO_FORMAT');
    const frames = Math.round((this.expected.presentationMs * EXPORT_FPS) / 1000) + CLOSING_HOLD_FRAMES;
    if (v.sampleSizes.length !== frames) throw new PublishCheckError('VIDEO_TIMING');
    if (v.sampleDeltas.some((d) => d * EXPORT_FPS !== v.timescale)) throw new PublishCheckError('VIDEO_TIMING');
    if (v.edits.some((e) => e.mediaTime !== 0 && e.mediaTime !== -1) || v.edits.length > 1) throw new PublishCheckError('VIDEO_TIMING');
    // The audio: AAC-LC 48 kHz mono, the parts' own config, 1024 samples a unit.
    let config;
    try {
      config = aacConfigOf(head, a.entry);
    } catch {
      throw new PublishCheckError('AUDIO_FORMAT');
    }
    if (config.objectType !== 2 || config.sampleRate !== EXPORT_RATE || config.channels !== 1 || a.timescale !== EXPORT_RATE) throw new PublishCheckError('AUDIO_FORMAT');
    if (`sha256:${createHash('sha256').update(config.asc).digest('hex')}` !== this.expected.parts[0]!.ascDigest) throw new PublishCheckError('AUDIO_FORMAT');
    if (a.sampleDeltas.slice(0, -1).some((d) => d !== AAC_UNIT) || (a.sampleDeltas.at(-1) ?? 0) > AAC_UNIT) throw new PublishCheckError('AUDIO_TIMING');
    // The pre-roll the edit list states: none (Android) or exactly the first part's priming, trimmed (iOS).
    let preroll = 0;
    if (a.edits.length > 0) {
      if (a.edits.length !== 1) throw new PublishCheckError('AUDIO_TIMING');
      preroll = a.edits[0]!.mediaTime / AAC_UNIT;
      if (!Number.isInteger(preroll) || (preroll !== 0 && preroll !== this.expected.parts[0]!.prerollUnits)) throw new PublishCheckError('AUDIO_TIMING');
    }
    const kept = this.expected.parts.reduce((n, p) => n + p.keptUnits, 0);
    if (a.sampleSizes.length !== preroll + kept) throw new PublishCheckError('AUDIO_MISMATCH');
    // Every sample of both tracks inside mdat, none overlapping another.
    const spans: Array<[number, number]> = [];
    for (const t of [v, a]) {
      for (let i = 0; i < t.sampleSizes.length; i += 1) {
        const from = t.sampleOffsets[i]!;
        const to = from + t.sampleSizes[i]!;
        if (t.sampleSizes[i]! <= 0 || from < mdatFrom || to > mdatTo) throw new PublishCheckError('SAMPLE_LAYOUT');
        spans.push([from, to]);
      }
    }
    spans.sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < spans.length; i += 1) if (spans[i]![0] < spans[i - 1]![1]) throw new PublishCheckError('SAMPLE_LAYOUT');
    // The audio units in decode order are in file order, so one pass reads them in order.
    const plan: AudioPlanUnit[] = [];
    let part = 0;
    let inPart = 0;
    for (let i = 0; i < a.sampleSizes.length; i += 1) {
      if (i > 0 && a.sampleOffsets[i]! <= a.sampleOffsets[i - 1]!) throw new PublishCheckError('SAMPLE_LAYOUT');
      if (i < preroll) {
        plan.push({ at: a.sampleOffsets[i]!, size: a.sampleSizes[i]!, part: -1 });
        continue;
      }
      while (inPart >= this.expected.parts[part]!.keptUnits) {
        part += 1;
        inPart = 0;
      }
      plan.push({ at: a.sampleOffsets[i]!, size: a.sampleSizes[i]!, part });
      inPart += 1;
    }
    this.facts = { videoFrames: v.sampleSizes.length, preroll };
    return plan;
  }

  /** The bytes [base, base + chunk.length) of the file: each audio unit they hold, in order, into its part's digest. */
  private feed(chunk: Buffer, base: number): void {
    const plan = this.plan!;
    let pos = base;
    const end = base + chunk.length;
    while (pos < end && this.next < plan.length) {
      const u = plan[this.next]!;
      if (this.unit === null) {
        if (u.at >= end) return;
        if (u.at < pos) throw new PublishCheckError('SAMPLE_LAYOUT');
        pos = u.at;
        this.unit = Buffer.alloc(u.size);
        this.unitFill = 0;
      }
      const take = Math.min(u.size - this.unitFill, end - pos);
      chunk.copy(this.unit, this.unitFill, pos - base, pos - base + take);
      this.unitFill += take;
      pos += take;
      if (this.unitFill === u.size) {
        const target = u.part < 0 ? this.preroll : this.partHashes[u.part]!;
        target.update(lengthPrefix(u.size)).update(this.unit);
        if (u.part < 0) this.prerollSeen += 1;
        else this.partUnits[u.part]! += 1;
        this.unit = null;
        this.next += 1;
      }
    }
  }
}
