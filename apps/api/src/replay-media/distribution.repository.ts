import type { ReplayDatabase } from './replay-database';

/**
 * S8B-07 CP2-B — the definers of migration 0207, called by the Replay pool only, as its own database role. The database
 * decides ownership, the gate, the source, the destination, every deadline and every erasure; nothing here caches an
 * answer. A storage key leaves this process only as the address of a store request, and no row is ever logged.
 */
export type DeliveryOutcome = 'SAVED_TO_DEVICE' | 'SHARE_COMPLETED' | 'HANDED_TO_SHARE_SHEET';
export const DELIVERY_OUTCOMES: readonly DeliveryOutcome[] = ['SAVED_TO_DEVICE', 'SHARE_COMPLETED', 'HANDED_TO_SHARE_SHEET'];

/** What the streamed check may answer for a refused file (0207's refusal words). */
export const PUBLISH_REFUSALS = [
  'SIZE', 'DIGEST', 'STRUCTURE', 'NOT_FASTSTART', 'MOOV_TOO_LARGE', 'SANITIZATION', 'VIDEO_FORMAT', 'VIDEO_TIMING',
  'AUDIO_FORMAT', 'AUDIO_TIMING', 'SAMPLE_LAYOUT', 'AUDIO_MISMATCH',
] as const;
export type PublishRefusalWord = (typeof PUBLISH_REFUSALS)[number];

export interface DestinationRow {
  readonly package_id: string;
  readonly destination_action: 'DOWNLOAD' | 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD';
  readonly destination_state: 'AUTHORIZED' | 'PUBLISHABLE' | 'ATTACHED' | 'PUBLISHED';
  readonly deliverable_for_ms: string | number;
}

export interface DeliveryCheckRow {
  readonly allowed: boolean;
  readonly reason: 'SOURCE_UNAVAILABLE' | 'NOT_AUTHORIZED' | null;
  readonly deliverable_for_ms: string | number;
}

export type UploadState = 'RESERVED' | 'VERIFYING' | 'VERIFIED' | 'COMMITTED' | 'REFUSED' | 'CANCELLED' | 'EXPIRED';

export interface UploadRow {
  readonly upload_id: string;
  readonly upload_state: UploadState;
  readonly refusal: string | null;
  readonly expires_in_ms: string | number;
}

/** One row per part of the export: what the streamed file must be (the key is the server's alone). */
export interface AttemptRow {
  readonly attempt_id: string;
  readonly storage_key: string;
  readonly byte_size: string | number;
  readonly sha256: string;
  readonly presentation_ms: string | number;
  readonly part_ordinal: number;
  readonly part_start_ms: string | number;
  readonly part_length_ms: string | number;
  readonly kept_units: number;
  readonly kept_digest: string;
  readonly asc_digest: string;
  readonly preroll_units: number;
  readonly preroll_digest: string | null;
}

export interface UploadStatusRow {
  readonly upload_state: UploadState;
  readonly refusal: string | null;
  readonly expires_in_ms: string | number;
  readonly media_state: 'ATTACHED' | 'WITHDRAWN' | 'PUBLISHED' | null;
}

export interface PublicVideoRow { readonly storage_key: string; readonly byte_size: string | number; readonly sha256: string }
export interface PublicSweepResult {
  readonly expired: number;
  readonly withdrawn: number;
  readonly published: number;
  readonly fingerprints: number;
  readonly late_outstanding: number;
}
export interface ClaimedPublicErasure { readonly storage_key: string; readonly lease_id: string }

export interface ExportFingerprint {
  readonly keptUnits: number;
  readonly keptDigest: string;
  readonly ascDigest: string;
  readonly prerollUnits: number;
  readonly prerollDigest: string | null;
}

export class DistributionRepository {
  constructor(private readonly db: ReplayDatabase) {}

  // ---- the media worker: the export part's fingerprint, before its completion ----

  async recordFingerprint(jobId: string, leaseId: string, f: ExportFingerprint): Promise<boolean> {
    const [row] = await this.db.query<{ ok: boolean }>(
      'SELECT public.server_record_export_audio_fingerprint_v1($1, $2, $3, $4, $5, $6, $7) AS ok',
      [jobId, leaseId, f.keptUnits, f.keptDigest, f.ascDigest, f.prerollUnits, f.prerollDigest]);
    return row?.ok === true;
  }

  // ---- the Replay Media Service ----

  destinations(userId: string, setId: string): Promise<DestinationRow[]> {
    return this.db.query<DestinationRow>('SELECT * FROM public.server_read_export_destinations_v1($1, $2)', [userId, setId]);
  }

  async check(userId: string, setId: string, packageId: string): Promise<DeliveryCheckRow | null> {
    const [row] = await this.db.query<DeliveryCheckRow>('SELECT * FROM public.server_check_export_delivery_v1($1, $2, $3)',
      [userId, setId, packageId]);
    return row ?? null;
  }

  async recordDelivery(userId: string, commandId: string, packageId: string, outcome: DeliveryOutcome): Promise<string | null> {
    const [row] = await this.db.query<{ o: string }>('SELECT public.server_record_export_delivery_v1($1, $2, $3, $4) AS o',
      [userId, commandId, packageId, outcome]);
    return row?.o ?? null;
  }

  async begin(userId: string, commandId: string, packageId: string, setId: string, byteSize: number, sha256: string): Promise<UploadRow | null> {
    const [row] = await this.db.query<UploadRow>('SELECT * FROM public.server_begin_public_media_upload_v1($1, $2, $3, $4, $5, $6)',
      [userId, commandId, packageId, setId, byteSize, sha256]);
    return row ?? null;
  }

  startAttempt(userId: string, uploadId: string): Promise<AttemptRow[]> {
    return this.db.query<AttemptRow>('SELECT * FROM public.server_start_public_media_attempt_v1($1, $2)', [userId, uploadId]);
  }

  async heartbeatAttempt(attemptId: string): Promise<boolean> {
    const [row] = await this.db.query<{ ok: boolean }>('SELECT public.server_heartbeat_public_media_attempt_v1($1) AS ok', [attemptId]);
    return row?.ok === true;
  }

  async finishAttempt(attemptId: string, outcome: 'VERIFIED' | 'INTERRUPTED' | PublishRefusalWord): Promise<string> {
    const [row] = await this.db.query<{ o: string }>('SELECT public.server_finish_public_media_attempt_v1($1, $2) AS o', [attemptId, outcome]);
    return row?.o ?? 'LEASE_LOST';
  }

  async commit(userId: string, uploadId: string): Promise<{ outcome: string; media_id: string | null } | null> {
    const [row] = await this.db.query<{ outcome: string; media_id: string | null }>(
      'SELECT * FROM public.server_commit_public_media_v1($1, $2)', [userId, uploadId]);
    return row ?? null;
  }

  async cancel(userId: string, uploadId: string): Promise<UploadState | null> {
    const [row] = await this.db.query<{ s: UploadState | null }>('SELECT public.server_cancel_public_media_upload_v1($1, $2) AS s', [userId, uploadId]);
    return row?.s ?? null;
  }

  async status(userId: string, uploadId: string): Promise<UploadStatusRow | null> {
    const [row] = await this.db.query<UploadStatusRow>('SELECT * FROM public.server_read_public_media_upload_v1($1, $2)', [userId, uploadId]);
    return row ?? null;
  }

  async withdraw(userId: string, packageId: string): Promise<boolean> {
    const [row] = await this.db.query<{ ok: boolean }>('SELECT public.server_withdraw_public_media_v1($1, $2) AS ok', [userId, packageId]);
    return row?.ok === true;
  }

  async resolvePublic(reference: string, viewerId: string): Promise<PublicVideoRow | null> {
    const [row] = await this.db.query<PublicVideoRow>('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [reference, viewerId]);
    return row ?? null;
  }

  // ---- the reaper ----

  async sweep(limit: number): Promise<PublicSweepResult> {
    const [row] = await this.db.query<PublicSweepResult>('SELECT * FROM public.server_sweep_public_media_v1($1)', [limit]);
    return row ?? { expired: 0, withdrawn: 0, published: 0, fingerprints: 0, late_outstanding: 0 };
  }

  claimErasures(limit: number, overdueSeconds: number): Promise<ClaimedPublicErasure[]> {
    return this.db.query<ClaimedPublicErasure>('SELECT * FROM public.server_claim_public_media_erasures_v1($1, $2)', [limit, overdueSeconds]);
  }

  async completeErasure(storageKey: string, leaseId: string): Promise<boolean> {
    const [row] = await this.db.query<{ ok: boolean }>('SELECT public.server_complete_public_media_erasure_v1($1, $2) AS ok', [storageKey, leaseId]);
    return row?.ok === true;
  }
}
