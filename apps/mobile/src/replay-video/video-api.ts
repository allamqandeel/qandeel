/**
 * S8B-07 CP2-B G-1 (0207 section 10b; the Product Owner's "G-1 FINAL AUTHORIZATION", 2026-11-30) — the creator's own
 * path to a finished Replay video, as the phone asks the API: the availability hint, one package per destination, the
 * publication once the video is attached, and «إلغاء النشر». A transport and nothing else: every request goes through the
 * AC-01 authorized seam (the bearer decided per request, never in a URL); every answer is decoded EXACTLY (an unknown
 * or extra key is refused); the identity is the token's, never a field; nothing here is logged.
 *
 *   GET  /replay/:replayId/versions/:versionId/video                  { createAvailable, shareAvailable, publishState }
 *        publishState: AVAILABLE | PUBLIC_PUBLICATION_NOT_OPEN | NOT_AVAILABLE (REPLAY-DIST-01 M-2c, 0208)
 *   POST /replay/:replayId/versions/:versionId/video-packages         { commandId, destination[, confirmed: true] }
 *   POST /replay/video-packages/:packageId/publish                    { commandId }
 *   POST /replay/video-packages/:packageId/unpublish                  { commandId }   (never gated)
 */
import type { RuntimeHttpFetch } from '../runtime-entry';

export type ReplayVideoDestination = 'DOWNLOAD' | 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD';

/**
 * REPLAY-DIST-01 M-2c (0208): the publication's truthful state. PUBLIC_PUBLICATION_NOT_OPEN: the shared Public gate itself is
 * closed (N-1-B), not this video refused; the sheet says so and prepares nothing.
 */
export type ReplayVideoPublishState = 'AVAILABLE' | 'PUBLIC_PUBLICATION_NOT_OPEN' | 'NOT_AVAILABLE';

export interface ReplayVideoAvailability {
  readonly create: boolean;
  readonly share: boolean;
  readonly publish: ReplayVideoPublishState;
}

/** A bounded answer: the package, one refusal word, or no readable answer (UNKNOWN: the same command may be asked again). */
export type ReplayVideoPackageAnswer =
  | { readonly kind: 'PACKAGE'; readonly packageId: string; readonly again: boolean }
  | { readonly kind: 'REFUSED'; readonly word: 'NOT_AVAILABLE_NOW' | 'SOURCE_CHANGED' | 'COMMAND_CONFLICT' }
  | { readonly kind: 'UNKNOWN' };
export type ReplayVideoPublishAnswer =
  | { readonly kind: 'PUBLISHED'; readonly again: boolean }
  | { readonly kind: 'REFUSED'; readonly word: 'NOT_AVAILABLE_NOW' | 'SOURCE_CHANGED' | 'COMMAND_CONFLICT' | 'VIDEO_NOT_ATTACHED' }
  | { readonly kind: 'UNKNOWN' };
export type ReplayVideoUnpublishAnswer =
  | { readonly kind: 'UNPUBLISHED'; readonly again: boolean }
  | { readonly kind: 'REFUSED'; readonly word: 'NOT_AVAILABLE_NOW' | 'COMMAND_CONFLICT' }
  | { readonly kind: 'UNKNOWN' };

export interface ReplayVideoApi {
  availability(replayId: string, versionId: string): Promise<ReplayVideoAvailability | null>;
  prepare(commandId: string, replayId: string, versionId: string, destination: ReplayVideoDestination): Promise<ReplayVideoPackageAnswer>;
  publish(commandId: string, packageId: string): Promise<ReplayVideoPublishAnswer>;
  unpublish(commandId: string, packageId: string): Promise<ReplayVideoUnpublishAnswer>;
}

export interface ReplayVideoApiConfig {
  /** Origin plus any base path, without a trailing slash. */
  readonly baseUrl: string;
  /** Always the AC-01 authorized seam in production. */
  readonly fetch: RuntimeHttpFetch;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const exactly = (v: unknown, keys: readonly string[]): v is Record<string, unknown> => {
  if (!isRecord(v)) return false;
  const actual = Object.keys(v);
  return actual.length === keys.length && keys.every((k) => actual.includes(k));
};
const sameId = (v: unknown, id: string): boolean => typeof v === 'string' && UUID.test(v) && v.toLowerCase() === id.toLowerCase();
const id = (v: string) => encodeURIComponent(v);
const PUBLISH_STATES: readonly ReplayVideoPublishState[] = ['AVAILABLE', 'PUBLIC_PUBLICATION_NOT_OPEN', 'NOT_AVAILABLE'];

export function decodeVideoAvailability(body: unknown): ReplayVideoAvailability | null {
  if (!exactly(body, ['createAvailable', 'shareAvailable', 'publishState'])) return null;
  const { createAvailable: create, shareAvailable: share, publishState: publish } = body;
  if (typeof create !== 'boolean' || typeof share !== 'boolean' || !PUBLISH_STATES.includes(publish as ReplayVideoPublishState)) return null;
  // Sharing, and any publication state but NOT_AVAILABLE, exist only where creating does (0207 10b; 0208 M-2c).
  if ((share || publish !== 'NOT_AVAILABLE') && !create) return null;
  return { create, share, publish: publish as ReplayVideoPublishState };
}

export function decodeVideoPackage(body: unknown, destination: ReplayVideoDestination): ReplayVideoPackageAnswer {
  if (exactly(body, ['outcome', 'packageId', 'destination']) && (body.outcome === 'PREPARED' || body.outcome === 'ALREADY_PREPARED')
      && typeof body.packageId === 'string' && UUID.test(body.packageId) && body.destination === destination) {
    return { kind: 'PACKAGE', packageId: body.packageId.toLowerCase(), again: body.outcome === 'ALREADY_PREPARED' };
  }
  if (exactly(body, ['outcome']) && (body.outcome === 'NOT_AVAILABLE_NOW' || body.outcome === 'SOURCE_CHANGED' || body.outcome === 'COMMAND_CONFLICT')) {
    return { kind: 'REFUSED', word: body.outcome };
  }
  return { kind: 'UNKNOWN' };
}

export function decodeVideoPublish(body: unknown, packageId: string): ReplayVideoPublishAnswer {
  if (exactly(body, ['outcome', 'packageId']) && (body.outcome === 'PUBLISHED' || body.outcome === 'ALREADY_PUBLISHED') && sameId(body.packageId, packageId)) {
    return { kind: 'PUBLISHED', again: body.outcome === 'ALREADY_PUBLISHED' };
  }
  if (exactly(body, ['outcome']) && (body.outcome === 'NOT_AVAILABLE_NOW' || body.outcome === 'SOURCE_CHANGED' || body.outcome === 'COMMAND_CONFLICT'
      || body.outcome === 'VIDEO_NOT_ATTACHED')) {
    return { kind: 'REFUSED', word: body.outcome };
  }
  return { kind: 'UNKNOWN' };
}

export function decodeVideoUnpublish(body: unknown, packageId: string): ReplayVideoUnpublishAnswer {
  if (exactly(body, ['outcome', 'packageId']) && (body.outcome === 'UNPUBLISHED' || body.outcome === 'ALREADY_UNPUBLISHED') && sameId(body.packageId, packageId)) {
    return { kind: 'UNPUBLISHED', again: body.outcome === 'ALREADY_UNPUBLISHED' };
  }
  if (exactly(body, ['outcome']) && (body.outcome === 'NOT_AVAILABLE_NOW' || body.outcome === 'COMMAND_CONFLICT')) return { kind: 'REFUSED', word: body.outcome };
  return { kind: 'UNKNOWN' };
}

export function createReplayVideoApi(config: ReplayVideoApiConfig): ReplayVideoApi {
  /** The body of a 2xx answer; null for anything else (a refusal, a 4xx, a 5xx or no network): never guessed at. */
  const exchange = async (method: 'GET' | 'POST', path: string, payload?: Record<string, unknown>): Promise<unknown> => {
    try {
      const response = await config.fetch(`${config.baseUrl}${path}`, {
        method,
        headers: payload === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      });
      if (response.status < 200 || response.status >= 300) return null;
      return await response.json();
    } catch {
      return null;
    }
  };

  return {
    async availability(replayId, versionId) {
      return decodeVideoAvailability(await exchange('GET', `/replay/${id(replayId)}/versions/${id(versionId)}/video`));
    },
    async prepare(commandId, replayId, versionId, destination) {
      // The publication's confirmation is the human's own; only the confirmed sheet reaches PUBLISH (the caller's rule).
      const payload = destination === 'PUBLISH_TO_PUBLIC_WORLD' ? { commandId, destination, confirmed: true } : { commandId, destination };
      return decodeVideoPackage(await exchange('POST', `/replay/${id(replayId)}/versions/${id(versionId)}/video-packages`, payload), destination);
    },
    async publish(commandId, packageId) {
      return decodeVideoPublish(await exchange('POST', `/replay/video-packages/${id(packageId)}/publish`, { commandId }), packageId);
    },
    async unpublish(commandId, packageId) {
      return decodeVideoUnpublish(await exchange('POST', `/replay/video-packages/${id(packageId)}/unpublish`, { commandId }), packageId);
    },
  };
}
