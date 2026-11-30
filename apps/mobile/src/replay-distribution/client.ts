/**
 * S8B-07 CP2-B (contract v0.2 FINAL §3, §4, §7; 0207) — the finished Replay video's delivery routes on the Replay Media
 * Service, as the phone asks them. A transport and nothing else: every request goes through the AC-01 authorized seam the
 * caller hands it (the bearer in a header, never in a URL); every answer is decoded EXACTLY (an unknown or extra key is
 * refused, never guessed at); no answer carries a key or a URL, and nothing here is logged.
 *
 *   GET    /voice/transient/export-sets/:setId/destinations          the packages this export may go to, and its deadline
 *   POST   /voice/transient/export-sets/:setId/checks/:packageId     the check before EVERY delivery (P-1)
 *   POST   /voice/transient/deliveries/:commandId                     the evidence after one (P-2)
 *   POST   /voice/transient/public-uploads/:commandId                 PUBLISH: reserve (idempotent under the command)
 *   PUT    /voice/transient/public-uploads/:uploadId/content          the one upload (native, from the working copy)
 *   GET    /voice/transient/public-uploads/:uploadId                  its state
 *   POST   /voice/transient/public-uploads/:uploadId/commit           commit (a retry answers the same object)
 *   DELETE /voice/transient/public-uploads/:uploadId                  cancel
 *   DELETE /voice/transient/public-videos/:packageId                  withdraw a published video
 */
import type { ReplayExportAudioFetch } from '../replay-export';

export type ReplayDestination = 'DOWNLOAD' | 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD';
export type ReplayDeliveryOutcome = 'SAVED_TO_DEVICE' | 'SHARE_COMPLETED' | 'HANDED_TO_SHARE_SHEET';
export type ReplayUploadState = 'RESERVED' | 'VERIFIED' | 'COMMITTED' | 'REFUSED' | 'CANCELLED' | 'EXPIRED';

export interface ReplayDestinationRow {
  readonly packageId: string;
  readonly destination: ReplayDestination;
  /** DOWNLOAD / SHARE: AUTHORIZED; PUBLISH: PUBLISHABLE before, PUBLISHED after its commit. */
  readonly state: string;
}
export interface ReplayDestinations {
  /** The server-known deadline of the working copy, from this answer's arrival (never extended by the phone). */
  readonly deliverableForMs: number;
  readonly destinations: readonly ReplayDestinationRow[];
}
export interface ReplayDeliveryCheck {
  readonly allowed: boolean;
  /** A bounded word when refused (SOURCE_UNAVAILABLE: the phone deletes its working copy). */
  readonly reason: string | null;
  readonly deliverableForMs: number;
}
export interface ReplayUploadAnswer {
  readonly uploadId: string;
  readonly state: ReplayUploadState;
  readonly refusal: string | null;
  readonly expiresInMs: number;
}

/** Why a delivery request was not answered: a bounded word only. */
export type ReplayDistributionFailure =
  | 'NOT_FOUND' | 'COMMAND_REUSED' | 'LIVE_CALL_ACTIVE' | 'FILE_TOO_LARGE' | 'UPLOAD_STATE' | 'BUSY' | 'INVALID' | 'NETWORK';
export type Answer<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly failure: ReplayDistributionFailure };

export interface ReplayDistributionClient {
  destinations(setId: string): Promise<Answer<ReplayDestinations>>;
  check(setId: string, packageId: string): Promise<Answer<ReplayDeliveryCheck>>;
  recordDelivery(commandId: string, packageId: string, outcome: ReplayDeliveryOutcome): Promise<Answer<string>>;
  beginUpload(commandId: string, request: { packageId: string; setId: string; byteSize: number; sha256: string }): Promise<Answer<ReplayUploadAnswer>>;
  /** The upload's own URL (the native PUT goes here); never a storage URL. */
  contentUrl(uploadId: string): string;
  /** The native PUT's answer body, decoded exactly: { state, refusal }. */
  decodeUploadBody(text: string): { readonly state: ReplayUploadState; readonly refusal: string | null } | null;
  uploadStatus(uploadId: string): Promise<Answer<{ readonly state: ReplayUploadState; readonly refusal: string | null; readonly expiresInMs: number; readonly media: string | null }>>;
  commit(uploadId: string): Promise<Answer<string>>;
  cancel(uploadId: string): Promise<Answer<ReplayUploadState>>;
  withdraw(packageId: string): Promise<Answer<boolean>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const SHA256 = /^sha256:[0-9a-f]{64}$/u;
const DESTINATIONS: readonly ReplayDestination[] = ['DOWNLOAD', 'SHARE_EXTERNALLY', 'PUBLISH_TO_PUBLIC_WORLD'];
const UPLOAD_STATES: readonly ReplayUploadState[] = ['RESERVED', 'VERIFIED', 'COMMITTED', 'REFUSED', 'CANCELLED', 'EXPIRED'];
const WORD = /^[A-Z][A-Z0-9_]{0,63}$/u;

const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const isMs = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const exactly = (v: unknown, keys: readonly string[]): v is Record<string, unknown> => {
  if (!isRecord(v)) return false;
  const actual = Object.keys(v);
  return actual.length === keys.length && keys.every((k) => actual.includes(k));
};
const wordOrNull = (v: unknown): v is string | null => v === null || (typeof v === 'string' && WORD.test(v));
const isUploadState = (v: unknown): v is ReplayUploadState => (UPLOAD_STATES as readonly unknown[]).includes(v);

export function decodeDestinations(body: unknown): ReplayDestinations | null {
  if (!exactly(body, ['deliverableForMs', 'destinations']) || !isMs(body.deliverableForMs) || !Array.isArray(body.destinations)) return null;
  const out: ReplayDestinationRow[] = [];
  for (const row of body.destinations) {
    if (!exactly(row, ['packageId', 'destination', 'state']) || typeof row.packageId !== 'string' || !UUID.test(row.packageId)
        || !(DESTINATIONS as readonly unknown[]).includes(row.destination) || typeof row.state !== 'string' || !WORD.test(row.state)) return null;
    out.push({ packageId: row.packageId.toLowerCase(), destination: row.destination as ReplayDestination, state: row.state });
  }
  return { deliverableForMs: body.deliverableForMs, destinations: out };
}

export function decodeCheck(body: unknown): ReplayDeliveryCheck | null {
  if (!exactly(body, ['allowed', 'reason', 'deliverableForMs']) || typeof body.allowed !== 'boolean' || !wordOrNull(body.reason) || !isMs(body.deliverableForMs)) return null;
  if (body.allowed !== (body.reason === null)) return null;
  return { allowed: body.allowed, reason: body.reason, deliverableForMs: body.deliverableForMs };
}

export function decodeUploadAnswer(body: unknown): ReplayUploadAnswer | null {
  if (!exactly(body, ['uploadId', 'state', 'refusal', 'expiresInMs']) || typeof body.uploadId !== 'string' || !UUID.test(body.uploadId)
      || !isUploadState(body.state) || !wordOrNull(body.refusal) || !isMs(body.expiresInMs)) return null;
  return { uploadId: body.uploadId.toLowerCase(), state: body.state, refusal: body.refusal, expiresInMs: body.expiresInMs };
}

export interface ReplayDistributionClientOptions {
  /** The Replay Media Service's origin plus any base path, without a trailing slash. */
  readonly baseUrl: string;
  readonly fetch: ReplayExportAudioFetch;
}

export function createReplayDistributionClient(options: ReplayDistributionClientOptions): ReplayDistributionClient {
  const url = (path: string) => `${options.baseUrl}${path}`;
  const id = (v: string) => encodeURIComponent(v);

  const send = async <T>(method: string, path: string, decode: (body: unknown) => T | null, body?: unknown): Promise<Answer<T>> => {
    let status: number;
    let parsed: unknown;
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await options.fetch(url(path), body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) });
      status = response.status;
      try { parsed = await response.json(); } catch { parsed = undefined; }
    } catch {
      return { ok: false, failure: 'NETWORK' };
    }
    const outcome = isRecord(parsed) ? parsed.outcome : undefined;
    if (status === 200) {
      const value = decode(parsed);
      return value === null ? { ok: false, failure: 'INVALID' } : { ok: true, value };
    }
    if (status === 404) return { ok: false, failure: 'NOT_FOUND' };
    if (status === 413) return { ok: false, failure: 'FILE_TOO_LARGE' };
    if (status === 409 && (outcome === 'COMMAND_REUSED' || outcome === 'LIVE_CALL_ACTIVE' || outcome === 'UPLOAD_STATE')) return { ok: false, failure: outcome };
    if (status === 400) return { ok: false, failure: 'INVALID' };
    return { ok: false, failure: 'BUSY' };
  };

  const valid = (...ids: string[]) => ids.every((v) => UUID.test(v));
  const invalid = async <T>(): Promise<Answer<T>> => ({ ok: false, failure: 'INVALID' });

  return {
    destinations: (setId) => (valid(setId) ? send('GET', `/voice/transient/export-sets/${id(setId)}/destinations`, decodeDestinations) : invalid()),
    check: (setId, packageId) => (valid(setId, packageId)
      ? send('POST', `/voice/transient/export-sets/${id(setId)}/checks/${id(packageId)}`, decodeCheck) : invalid()),
    recordDelivery: (commandId, packageId, outcome) => (valid(commandId, packageId)
      ? send('POST', `/voice/transient/deliveries/${id(commandId)}`, (b) => (exactly(b, ['outcome']) && wordOrNull(b.outcome) && b.outcome !== null ? b.outcome : null),
        { packageId, outcome })
      : invalid()),
    beginUpload: (commandId, request) => (valid(commandId, request.packageId, request.setId) && Number.isSafeInteger(request.byteSize) && request.byteSize > 0
        && SHA256.test(request.sha256)
      ? send('POST', `/voice/transient/public-uploads/${id(commandId)}`, decodeUploadAnswer, request) : invalid()),
    contentUrl: (uploadId) => url(`/voice/transient/public-uploads/${id(uploadId)}/content`),
    decodeUploadBody: (text) => {
      let body: unknown;
      try { body = JSON.parse(text); } catch { return null; }
      return exactly(body, ['state', 'refusal']) && isUploadState(body.state) && wordOrNull(body.refusal) ? { state: body.state, refusal: body.refusal } : null;
    },
    uploadStatus: (uploadId) => (valid(uploadId)
      ? send('GET', `/voice/transient/public-uploads/${id(uploadId)}`, (b) => (exactly(b, ['state', 'refusal', 'expiresInMs', 'media']) && isUploadState(b.state)
          && wordOrNull(b.refusal) && isMs(b.expiresInMs) && wordOrNull(b.media) ? { state: b.state, refusal: b.refusal, expiresInMs: b.expiresInMs, media: b.media } : null))
      : invalid()),
    commit: (uploadId) => (valid(uploadId)
      ? send('POST', `/voice/transient/public-uploads/${id(uploadId)}/commit`, (b) => (exactly(b, ['outcome']) && typeof b.outcome === 'string' && WORD.test(b.outcome) ? b.outcome : null))
      : invalid()),
    cancel: (uploadId) => (valid(uploadId)
      ? send('DELETE', `/voice/transient/public-uploads/${id(uploadId)}`, (b) => (exactly(b, ['state']) && isUploadState(b.state) ? b.state : null)) : invalid()),
    withdraw: (packageId) => (valid(packageId)
      ? send('DELETE', `/voice/transient/public-videos/${id(packageId)}`, (b) => (exactly(b, ['withdrawn']) && typeof b.withdrawn === 'boolean' ? b.withdrawn : null)) : invalid()),
  };
}
