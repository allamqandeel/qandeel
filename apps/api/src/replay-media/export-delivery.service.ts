import {
  BadRequestException, ConflictException, HttpException, HttpStatus, NotFoundException, PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { Transform, type TransformCallback } from 'node:stream';
import type { TelemetryService } from '../observability/telemetry.service';
import { parseByteRange } from '../voice-media/byte-range';
import {
  DELIVERY_OUTCOMES, type AttemptRow, type DeliveryOutcome, type DistributionRepository, type UploadState,
} from './distribution.repository';
import { PublishCheckError, PublishedVideoCheck, type ExpectedExport } from './export-audio-fingerprint';
import { PUBLIC_VIDEO_MAX_BYTES, type PublicVideoStore } from './transient-audio.store';
import { boundedRecheck, type OpenedTransient } from './transient-stream';

/**
 * S8B-07 CP2-B (contract v0.2 FINAL §4 – §7 and its annex; 0207) — the finished video's delivery, on the Replay Media
 * Service only. The database decides every answer on every request; nothing here caches one, and nothing is logged.
 *
 *   GET    /voice/transient/export-sets/:setId/destinations        → { deliverableForMs, destinations[{ packageId, destination, state }] }
 *   POST   /voice/transient/export-sets/:setId/checks/:packageId   → { allowed, reason, deliverableForMs } (before every save / share)
 *   POST   /voice/transient/deliveries/:commandId                  → { outcome } (body { packageId, outcome }: one bounded word)
 *   POST   /voice/transient/public-uploads/:commandId              → { uploadId, state, refusal, expiresInMs }
 *                                                                    (body { packageId, setId, byteSize, sha256 })
 *   PUT    /voice/transient/public-uploads/:uploadId/content       → { state, refusal } (the sanitized file, video/mp4, streamed)
 *   GET    /voice/transient/public-uploads/:uploadId               → { state, refusal, expiresInMs, media }
 *   POST   /voice/transient/public-uploads/:uploadId/commit        → { outcome } (the person's explicit publish of the verified video)
 *   DELETE /voice/transient/public-uploads/:uploadId               → { state }
 *   DELETE /voice/transient/public-videos/:packageId               → { withdrawn }
 *   GET    /public/replay-videos/:reference                        → the published video, whole or one Range, every range asked again
 *
 * The upload is checked in the same pass it is written (size, sha256, the MP4 and its V1 sanitization, the audio against
 * the export's fingerprint); the object is written ONCE under its attempt's own key, which no client ever learns, and is
 * attached only by the commit. Refusals are bounded words only.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const SHA256 = /^sha256:[0-9a-f]{64}$/u;
const REFERENCE = /^rdx1_[0-9a-f]{32}$/u;
/** The attempt's heartbeat (its lease is 60 s): the stream stops the moment the database refuses it (control D). */
export const PUBLIC_UPLOAD_HEARTBEAT_MS = 20_000;
/** A store read must begin answering within this budget (the Voice Note read's own). */
const PUBLIC_STORE_OPEN_MS = 15_000;
/** A published video has no source deadline; the response lifetime cap (10 min) ends each response first. */
const PUBLIC_SERVE_FOR_MS = 600_000;

interface DatabaseError { readonly code?: string; readonly message?: string }
type Settled<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: DatabaseError };
const settle = <T>(promise: Promise<T>): Promise<Settled<T>> =>
  promise.then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error: (error ?? {}) as DatabaseError }));
const count = (value: string | number | null | undefined): number => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
};
const notFound = () => new NotFoundException({ outcome: 'NOT_FOUND' });
const busy = () => new ServiceUnavailableException({ outcome: 'BUSY' });
const invalid = () => new BadRequestException({ outcome: 'INVALID_REQUEST' });

export interface DestinationsAnswer {
  readonly deliverableForMs: number;
  readonly destinations: ReadonlyArray<{ readonly packageId: string; readonly destination: string; readonly state: string }>;
}
export interface CheckAnswer { readonly allowed: boolean; readonly reason: string | null; readonly deliverableForMs: number }
export interface UploadAnswer { readonly uploadId: string; readonly state: UploadState; readonly refusal: string | null; readonly expiresInMs: number }
export interface UploadStatusAnswer { readonly state: UploadState; readonly refusal: string | null; readonly expiresInMs: number; readonly media: string | null }

/** The exact keys of a JSON body, nothing more. */
function exactly(body: unknown, keys: readonly string[]): body is Record<string, unknown> {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return false;
  const actual = Object.keys(body);
  return actual.length === keys.length && keys.every((k) => actual.includes(k));
}

/** The export the upload must be, from the attempt's rows (one per part, in order). */
export function expectedOf(rows: readonly AttemptRow[]): ExpectedExport {
  const first = rows[0]!;
  return {
    presentationMs: count(first.presentation_ms), byteSize: count(first.byte_size), sha256: first.sha256,
    parts: rows.map((r) => ({
      startMs: count(r.part_start_ms), lengthMs: count(r.part_length_ms), keptUnits: r.kept_units, keptDigest: r.kept_digest,
      ascDigest: r.asc_digest, prerollUnits: r.preroll_units, prerollDigest: r.preroll_digest,
    })),
  };
}

export class ExportDeliveryService {
  constructor(
    private readonly repository: DistributionRepository,
    private readonly store: PublicVideoStore,
    private readonly telemetry: TelemetryService | null = null,
    private readonly heartbeatMs: number = PUBLIC_UPLOAD_HEARTBEAT_MS,
  ) {}

  async destinations(userId: string, setId: string): Promise<DestinationsAnswer> {
    if (!UUID.test(setId)) throw this.refused('destinations', notFound());
    const rows = await this.ask('destinations', () => this.repository.destinations(userId, setId));
    this.signal('destinations', 'success');
    return {
      deliverableForMs: rows.length === 0 ? 0 : Math.min(...rows.map((r) => count(r.deliverable_for_ms))),
      destinations: rows.map((r) => ({ packageId: r.package_id, destination: r.destination_action, state: r.destination_state })),
    };
  }

  async check(userId: string, setId: string, packageId: string): Promise<CheckAnswer> {
    if (!UUID.test(setId) || !UUID.test(packageId)) throw this.refused('check', notFound());
    const row = await this.ask('check', () => this.repository.check(userId, setId, packageId));
    if (row === null) throw this.refused('check', busy(), 'integrity_failure');
    this.signal('check', row.allowed ? 'success' : 'refused_expected');
    return { allowed: row.allowed === true, reason: row.allowed ? null : row.reason, deliverableForMs: row.allowed ? count(row.deliverable_for_ms) : 0 };
  }

  async recordDelivery(userId: string, commandId: string, body: unknown): Promise<{ outcome: string }> {
    if (!UUID.test(commandId) || !exactly(body, ['packageId', 'outcome']) || typeof body.packageId !== 'string'
        || !UUID.test(body.packageId) || !DELIVERY_OUTCOMES.includes(body.outcome as DeliveryOutcome)) {
      throw this.refused('evidence', invalid());
    }
    const packageId = body.packageId;
    const outcome = await this.ask('evidence', () => this.repository.recordDelivery(userId, commandId, packageId, body.outcome as DeliveryOutcome));
    if (outcome === null) throw this.refused('evidence', busy(), 'integrity_failure');
    this.signal('evidence', 'success');
    return { outcome };
  }

  async beginUpload(userId: string, commandId: string, body: unknown): Promise<UploadAnswer> {
    if (!UUID.test(commandId) || !exactly(body, ['packageId', 'setId', 'byteSize', 'sha256'])
        || typeof body.packageId !== 'string' || !UUID.test(body.packageId) || typeof body.setId !== 'string' || !UUID.test(body.setId)
        || !Number.isSafeInteger(body.byteSize) || (body.byteSize as number) < 1 || typeof body.sha256 !== 'string' || !SHA256.test(body.sha256)) {
      throw this.refused('upload', invalid());
    }
    if ((body.byteSize as number) > PUBLIC_VIDEO_MAX_BYTES) throw this.refused('upload', new PayloadTooLargeException({ outcome: 'FILE_TOO_LARGE' }));
    const { packageId, setId, byteSize, sha256 } = body as { packageId: string; setId: string; byteSize: number; sha256: string };
    const row = await this.ask('upload', () => this.repository.begin(userId, commandId, packageId, setId, byteSize, sha256));
    if (row === null) throw this.refused('upload', busy(), 'integrity_failure');
    this.signal('upload', 'success');
    return { uploadId: row.upload_id, state: row.upload_state, refusal: row.refusal, expiresInMs: count(row.expires_in_ms) };
  }

  /**
   * The sanitized file, streamed once: every byte is checked as it passes and written under the attempt's own key. The
   * attempt ends VERIFIED only when the check passed in full and the stored size is the file's; a refusal word when the
   * file is not the export; INTERRUPTED when the stream broke, a live call started or the database refused the heartbeat.
   */
  async receiveUpload(userId: string, uploadId: string, request: IncomingMessage, clientGone: AbortSignal): Promise<{ state: UploadState; refusal: string | null }> {
    if (!UUID.test(uploadId)) throw this.refused('content', notFound());
    const type = String(request.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
    const length = Number(request.headers['content-length']);
    if (type !== 'video/mp4' || !Number.isSafeInteger(length) || length < 1) throw this.refused('content', invalid());
    const rows = await this.ask('content', () => this.repository.startAttempt(userId, uploadId));
    if (rows.length === 0) {
      // The database ended the upload (its time, its attempts, its package): its status names the end.
      const status = await this.ask('content', () => this.repository.status(userId, uploadId));
      if (status === undefined || status === null) throw this.refused('content', notFound());
      this.signal('content', 'refused_expected');
      return { state: status.upload_state, refusal: status.refusal };
    }
    const attempt = rows[0]!;
    const expected = expectedOf(rows);
    if (length !== expected.byteSize) {
      await settle(this.repository.finishAttempt(attempt.attempt_id, 'SIZE'));
      this.signal('content', 'refused_expected');
      return { state: 'REFUSED', refusal: 'SIZE' };
    }
    const stop = new AbortController();
    const signal = AbortSignal.any([clientGone, stop.signal]);
    const beat = setInterval(() => {
      void this.repository.heartbeatAttempt(attempt.attempt_id).then((alive) => {
        if (!alive) stop.abort();
      }, () => stop.abort());
    }, this.heartbeatMs);
    let outcome: 'VERIFIED' | 'INTERRUPTED' | PublishCheckError['refusal'] = 'INTERRUPTED';
    let stopStream: (() => void) | null = null;
    try {
      const check = new PublishedVideoCheck(expected);
      const tee = new Transform({
        transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback) {
          try {
            check.write(chunk);
            done(null, chunk);
          } catch (error) {
            done(error as Error);
          }
        },
      });
      const fed = request.pipe(tee);
      // HONOR H-7 (2026-11-30): the stream's error is answered by the store's rejection and the outcome below; once the
      // store has stopped listening, a late one must not escape as an unhandled 'error' and end the whole service.
      tee.on('error', () => undefined);
      request.once('error', (error) => tee.destroy(error));
      // Stopped (a refused heartbeat: a live call, the gate, the reservation's end; or the client gone): no byte more.
      stopStream = () => tee.destroy(new Error('public video upload stopped'));
      signal.addEventListener('abort', stopStream, { once: true });
      await this.store.putPublicVideo(attempt.storage_key, fed, expected.byteSize, signal);
      check.finish();
      const stored = await this.store.headPublicVideo(attempt.storage_key, AbortSignal.timeout(PUBLIC_STORE_OPEN_MS));
      outcome = stored === expected.byteSize ? 'VERIFIED' : 'INTERRUPTED';
    } catch (error) {
      // A stopped stream is INTERRUPTED whatever its partial bytes looked like; otherwise the check's word.
      outcome = !signal.aborted && error instanceof PublishCheckError ? error.refusal : 'INTERRUPTED';
      request.resume();
    } finally {
      clearInterval(beat);
      if (stopStream !== null) signal.removeEventListener('abort', stopStream);
    }
    const finished = await this.ask('content', () => this.repository.finishAttempt(attempt.attempt_id, outcome));
    const state: UploadState = finished === 'VERIFIED' ? 'VERIFIED' : finished === 'REFUSED' ? 'REFUSED' : 'RESERVED';
    this.signal('content', finished === 'VERIFIED' ? 'success' : finished === 'REFUSED' ? 'refused_expected' : 'interrupted');
    if (finished === 'LEASE_LOST') return { state: 'RESERVED', refusal: null };
    return { state, refusal: state === 'REFUSED' ? outcome : null };
  }

  async status(userId: string, uploadId: string): Promise<UploadStatusAnswer> {
    if (!UUID.test(uploadId)) throw this.refused('status', notFound());
    const row = await this.ask('status', () => this.repository.status(userId, uploadId));
    if (row === null) throw this.refused('status', notFound());
    this.signal('status', 'success');
    return { state: row.upload_state, refusal: row.refusal, expiresInMs: count(row.expires_in_ms), media: row.media_state };
  }

  async commit(userId: string, uploadId: string): Promise<{ outcome: string }> {
    if (!UUID.test(uploadId)) throw this.refused('commit', notFound());
    const row = await this.ask('commit', () => this.repository.commit(userId, uploadId));
    if (row === null) throw this.refused('commit', busy(), 'integrity_failure');
    this.signal('commit', row.outcome === 'COMMITTED' || row.outcome === 'ALREADY_COMMITTED' ? 'success' : 'refused_expected');
    return { outcome: row.outcome };
  }

  async cancel(userId: string, uploadId: string): Promise<{ state: UploadState }> {
    if (!UUID.test(uploadId)) throw this.refused('cancel', notFound());
    const state = await this.ask('cancel', () => this.repository.cancel(userId, uploadId));
    if (state === null) throw this.refused('cancel', notFound());
    this.signal('cancel', 'success');
    return { state };
  }

  async withdraw(userId: string, packageId: string): Promise<{ withdrawn: boolean }> {
    if (!UUID.test(packageId)) throw this.refused('withdraw', notFound());
    const withdrawn = await this.ask('withdraw', () => this.repository.withdraw(userId, packageId));
    this.signal('withdraw', 'success');
    return { withdrawn };
  }

  /** A published video for an admitted viewer: the I-06C publication, its approvals and the object asked on every request. */
  async openPublic(viewerId: string, reference: string, rangeHeader: unknown, signal: AbortSignal): Promise<OpenedTransient> {
    if (!REFERENCE.test(reference)) throw this.refused('public_read', notFound());
    const row = await this.ask('public_read', () => this.repository.resolvePublic(reference, viewerId));
    if (row === null) throw this.refused('public_read', notFound());
    const size = count(row.byte_size);
    const range = parseByteRange(rangeHeader, size);
    if (range === 'UNSATISFIABLE') {
      throw this.refused('public_read', new HttpException({ outcome: 'RANGE_NOT_SATISFIABLE' }, HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE));
    }
    const opening = new AbortController();
    const budget = setTimeout(() => opening.abort(), PUBLIC_STORE_OPEN_MS);
    const body = await settle(this.store.openPublicVideo(row.storage_key, range, AbortSignal.any([signal, opening.signal])))
      .finally(() => clearTimeout(budget));
    if (!body.ok || body.value === null) throw this.refused('public_read', busy(), body.ok ? 'integrity_failure' : 'transport_failure');
    this.signal('public_read', 'success');
    return {
      status: range ? 206 : 200,
      contentLength: range ? range.end - range.start + 1 : size,
      contentRange: range ? `bytes ${range.start}-${range.end}/${size}` : null,
      body: body.value,
      serveForMs: PUBLIC_SERVE_FOR_MS,
      contentType: 'video/mp4',
    };
  }

  /** The in-stream re-check of a public read (every 5 s): withdrawn, ended or unanswered within the budget stops it. */
  recheckPublic(viewerId: string, reference: string, timeoutMs: number): Promise<boolean> {
    return boundedRecheck(() => this.repository.resolvePublic(reference, viewerId).then((row) => row !== null), timeoutMs);
  }

  recordStream(outcome: string): void {
    this.signal('public_stream', outcome);
  }

  private async ask<T>(operation: string, query: () => Promise<T>): Promise<T> {
    const answer = await settle(query());
    if (answer.ok) return answer.value;
    const { code, message } = answer.error;
    if (code === '22023') throw this.refused(operation, invalid());
    if (code === '23505' && message === 'COMMAND_REUSED') throw this.refused(operation, new ConflictException({ outcome: 'COMMAND_REUSED' }), 'command_reused');
    if (code === '54000' && message === 'FILE_TOO_LARGE') throw this.refused(operation, new PayloadTooLargeException({ outcome: 'FILE_TOO_LARGE' }));
    if (code === 'P0001' && message === 'LIVE_CALL_ACTIVE') {
      throw this.refused(operation, new ConflictException({ outcome: 'LIVE_CALL_ACTIVE' }), 'live_call_active');
    }
    if (code === 'P0002' && message === 'PUBLIC_MEDIA_NOT_AVAILABLE') throw this.refused(operation, notFound());
    if (code === '55000' && message === 'PUBLIC_MEDIA_STATE') throw this.refused(operation, new ConflictException({ outcome: 'UPLOAD_STATE' }));
    throw this.refused(operation, busy(), 'transport_failure');
  }

  private refused(operation: string, error: HttpException, outcome = 'refused_expected'): HttpException {
    this.signal(operation, outcome);
    return error;
  }

  private signal(operation: string, outcome: string): void {
    try {
      this.telemetry?.recordOperationalOutcome('REPLAY_MEDIA', operation, outcome);
    } catch {
      // Observability is best-effort.
    }
  }
}
