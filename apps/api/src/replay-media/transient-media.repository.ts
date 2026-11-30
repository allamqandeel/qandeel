import type { ReplayDatabase } from './replay-database';
import type { ExportJobRow } from './transient-export-plan';

/**
 * S8B-07 CP1-B — the transient media definers of migration 0196, called by the Replay pool only, as its own database
 * role (INFRA-07 P-3). The database decides ownership, readability, currency, the cap, the generations and every
 * erasure; nothing here caches an answer. No row returned here is ever logged: a storage key leaves this process only
 * as the address of a store request.
 */
export const TRANSIENT_FAILURE_CLASSES = [
  'SOURCE_UNAVAILABLE', 'OBJECT_MISSING', 'DECODE_FAILED', 'LENGTH_MISMATCH', 'TIME_CAP', 'SCRATCH_CAP', 'GENERATION_MISMATCH',
] as const;
export type TransientFailureClass = (typeof TRANSIENT_FAILURE_CLASSES)[number];

export interface ClaimedJob { readonly job_id: string; readonly lease_id: string }

/** One row of `server_read_transient_media_job_v1`: the JOB row first, then plan rows and SEGMENT rows. */
export interface JobInputRow {
  readonly entry: 'JOB' | 'SEGMENT' | 'GAP' | 'WINDOW' | 'AUDIBLE' | 'MIX' | 'HELD';
  readonly owner_kind: 'LISTENING' | 'REPLAY_PLAYBACK' | 'REPLAY_EXPORT' | null;
  readonly generation: number | null;
  readonly storage_key: string | null;
  readonly expected_duration_ms: string | number | null;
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

export type CompletionOutcome = 'READY' | 'FAILED' | 'EXPIRED' | 'LEASE_LOST';

export interface JobFacts {
  readonly wallMs: number;
  readonly cpuMs: number;
  readonly bytesRead: number;
  readonly storeOps: number;
}

export interface SweepResult { readonly expired: number; readonly late_marked: number; readonly late_outstanding: number; readonly purged: number }
export interface ClaimedErasure { readonly storage_key: string; readonly lease_id: string }

/** The content-free health read: ages in milliseconds and counts. */
export interface ReplayHealthRow {
  readonly oldest_pending_age_ms: string | number | null;
  readonly pending_over_60s: number;
  readonly pool_heartbeat_age_ms: string | number | null;
  readonly watchdog_heartbeat_age_ms: string | number | null;
  readonly erasures_due: number;
  readonly erasures_late: number;
}

/** One row of a set, as `server_request_transient_media_v1` answers it (no key, no recording, no digest). */
export interface TransientSetRow {
  readonly set_id: string;
  readonly artifact_id: string;
  readonly run_ordinal: number;
  readonly generation: number;
  readonly job_state: 'PENDING' | 'RUNNING' | 'READY' | 'FAILED' | 'RELEASED' | 'EXPIRED';
  readonly failure_class: string | null;
  readonly expected_duration_ms: string | number;
  readonly duration_ms: string | number | null;
  readonly readable_for_ms: string | number;
  readonly reason: 'EXPIRED' | 'DELETED' | null;
}

/** One row of the presentation map's source (`server_read_transient_media_map_v1`): the plan, with each row's run. */
export interface TransientMapRow {
  readonly entry_ordinal: number;
  readonly row_kind: 'RUN' | 'ITEM' | 'WINDOW' | 'AUDIBLE' | 'MIX' | 'HELD' | 'GAP' | 'TEXT' | 'BOUNDARY';
  readonly run_ordinal: number | null;
  readonly window_ordinal: number | null;
  readonly selected_ordinal: number | null;
  readonly track: 'USER' | 'QANDEEL' | 'NOTE' | null;
  readonly clock_start_ms: string | number | null;
  readonly clock_end_ms: string | number | null;
  readonly elapsed_ms: string | number | null;
  readonly gap_kind: string | null;
  readonly boundary_kind: 'SAME_RECORDING' | 'CROSS_RECORDING' | null;
}

/** One moment of `server_read_replay_version_availability_v1` (0202, RB-2 / S3), with the version binding on every row. */
export interface ReplayAvailabilityRow {
  readonly replay_id: string;
  readonly replay_version_id: string;
  readonly replay_version_revision: number;
  readonly source_window_binding_digest: string | null;
  readonly ledger_through_sp: number | null;
  readonly ledger_through_event_sequence: string | number | null;
  readonly selected_ordinal: number;
  readonly availability_state: 'RECORDED' | 'UNESTABLISHED' | 'BROKEN' | 'ORDINAL_ONLY';
  readonly placement: 'IN_RECORDING' | 'AFTER_END' | null;
  readonly run_ordinal: number | null;
  readonly clock_ms: string | number | null;
}

/**
 * One row of `server_read_replay_version_attention_v1` (0205, INTEL-LIVE-01 CP3): the VERSION row first, then one EVENT row
 * per attention event of the calls the version presents, each with the version binding.
 */
export interface ReplayAttentionRow {
  readonly entry: 'VERSION' | 'EVENT';
  readonly replay_id: string;
  readonly replay_version_id: string;
  readonly replay_version_revision: number;
  readonly source_window_binding_digest: string | null;
  readonly call_ordinal: number | null;
  readonly event_seq: string | number | null;
  readonly track: string | null;
  readonly op: string | null;
  readonly subject_key: string | null;
  readonly label: string | null;
  readonly kind: string | null;
  readonly confidence: string | null;
  readonly thread_ref: string | null;
  readonly anchor_run_ordinal: number | null;
  readonly anchor_clock_ms: string | number | null;
  readonly floor_basis: string | null;
  readonly floor_placement: string | null;
  readonly floor_run_ordinal: number | null;
  readonly floor_clock_ms: string | number | null;
}

/** The per-request read (every GET, every Range): the key stays in this process, the deadline is the database's. */
export interface TransientReadRow {
  readonly storage_key: string;
  readonly byte_size: string | number;
  readonly duration_ms: string | number;
  readonly serve_until: Date;
  readonly db_now: Date;
}

export interface TransientCheckRow {
  readonly readable: boolean;
  readonly job_state: TransientSetRow['job_state'];
  readonly failure_class: string | null;
  readonly readable_for_ms: string | number;
  readonly reason: 'EXPIRED' | 'DELETED' | null;
}

export class TransientMediaRepository {
  constructor(private readonly db: ReplayDatabase) {}

  // ---- The Replay Media Service (step 3): every answer is the database's, on every request ----

  request(userId: string, ownerKind: 'LISTENING' | 'REPLAY_PLAYBACK', subjectRef: string, commandId: string): Promise<TransientSetRow[]> {
    return this.db.query<TransientSetRow>('SELECT * FROM public.server_request_transient_media_v1($1, $2, $3, $4)',
      [userId, ownerKind, subjectRef, commandId]);
  }

  /**
   * S8B-07 CP-β.3 (0206): the export's audio of an I-06C package — the layout from the phone's stated reading paces, then
   * the one request path. The database refuses everything 0196's request refuses, and a package that is not the creator's
   * own DOWNLOAD / SHARE_EXTERNALLY package AUTHORIZED_FOR_DELIVERY, of a FINALIZED V2 version, with the gate open.
   */
  requestExportAudio(userId: string, packageId: string, commandId: string, textPaceMs: readonly number[]): Promise<TransientSetRow[]> {
    return this.db.query<TransientSetRow>('SELECT * FROM public.server_request_transient_export_audio_v1($1, $2, $3, $4::integer[])',
      [userId, packageId, commandId, textPaceMs]);
  }

  map(userId: string, replayId: string, versionId: string): Promise<TransientMapRow[]> {
    return this.db.query<TransientMapRow>('SELECT * FROM public.server_read_transient_media_map_v1($1, $2, $3)', [userId, replayId, versionId]);
  }

  availability(userId: string, replayId: string, versionId: string): Promise<ReplayAvailabilityRow[]> {
    return this.db.query<ReplayAvailabilityRow>('SELECT * FROM public.server_read_replay_version_availability_v1($1, $2, $3)',
      [userId, replayId, versionId]);
  }

  attention(userId: string, replayId: string, versionId: string): Promise<ReplayAttentionRow[]> {
    return this.db.query<ReplayAttentionRow>('SELECT * FROM public.server_read_replay_version_attention_v1($1, $2, $3)',
      [userId, replayId, versionId]);
  }

  async read(userId: string, artifactId: string): Promise<TransientReadRow | null> {
    const [row] = await this.db.query<TransientReadRow>('SELECT * FROM public.server_read_transient_media_v1($1, $2)', [userId, artifactId]);
    return row ?? null;
  }

  async check(userId: string, artifactId: string): Promise<TransientCheckRow | null> {
    const [row] = await this.db.query<TransientCheckRow>('SELECT * FROM public.server_check_transient_media_v1($1, $2)', [userId, artifactId]);
    return row ?? null;
  }

  async release(userId: string, artifactId: string): Promise<TransientSetRow['job_state'] | null> {
    const [row] = await this.db.query<{ job_state: TransientSetRow['job_state'] }>(
      'SELECT * FROM public.server_release_transient_media_v1($1, $2)', [userId, artifactId]);
    return row?.job_state ?? null;
  }

  // ---- The media worker, the reaper and the watchdog (step 2) ----

  claimJobs(limit: number): Promise<ClaimedJob[]> {
    return this.db.query<ClaimedJob>('SELECT * FROM public.server_claim_transient_media_jobs_v1($1)', [limit]);
  }

  readJob(jobId: string, leaseId: string): Promise<JobInputRow[]> {
    return this.db.query<JobInputRow>('SELECT * FROM public.server_read_transient_media_job_v1($1, $2)', [jobId, leaseId]);
  }

  /** S8B-07 CP-β.3 (0206): an export part's inputs (the JOB row, its runs, their plan and segment rows). */
  readExportJob(jobId: string, leaseId: string): Promise<ExportJobRow[]> {
    return this.db.query<ExportJobRow>('SELECT * FROM public.server_read_transient_export_job_v1($1, $2)', [jobId, leaseId]);
  }

  async heartbeat(jobId: string, leaseId: string): Promise<boolean> {
    const [row] = await this.db.query<{ ok: boolean }>('SELECT public.server_heartbeat_transient_media_job_v1($1, $2) AS ok', [jobId, leaseId]);
    return row?.ok === true;
  }

  async complete(jobId: string, leaseId: string, byteSize: number, durationMs: number, pcmDigest: string, facts: JobFacts): Promise<CompletionOutcome> {
    const [row] = await this.db.query<{ outcome: CompletionOutcome }>(
      'SELECT public.server_complete_transient_media_job_v1($1, $2, $3, $4, $5, $6, $7, $8, $9) AS outcome',
      [jobId, leaseId, byteSize, durationMs, pcmDigest, facts.wallMs, facts.cpuMs, facts.bytesRead, facts.storeOps]);
    return row?.outcome ?? 'LEASE_LOST';
  }

  async fail(jobId: string, leaseId: string, failureClass: TransientFailureClass, facts: JobFacts): Promise<boolean> {
    const [row] = await this.db.query<{ ok: boolean }>(
      'SELECT public.server_fail_transient_media_job_v1($1, $2, $3, $4, $5, $6, $7) AS ok',
      [jobId, leaseId, failureClass, facts.wallMs, facts.cpuMs, facts.bytesRead, facts.storeOps]);
    return row?.ok === true;
  }

  async sweep(limit: number): Promise<SweepResult> {
    const [row] = await this.db.query<SweepResult>('SELECT * FROM public.server_sweep_transient_media_v1($1)', [limit]);
    return row ?? { expired: 0, late_marked: 0, late_outstanding: 0, purged: 0 };
  }

  claimErasures(limit: number, overdueSeconds: number): Promise<ClaimedErasure[]> {
    return this.db.query<ClaimedErasure>('SELECT * FROM public.server_claim_transient_media_erasures_v1($1, $2)', [limit, overdueSeconds]);
  }

  async completeErasure(storageKey: string, leaseId: string): Promise<boolean> {
    const [row] = await this.db.query<{ ok: boolean }>('SELECT public.server_complete_transient_media_erasure_v1($1, $2) AS ok', [storageKey, leaseId]);
    return row?.ok === true;
  }

  async beat(instanceId: string, role: 'REPLAY_MEDIA' | 'REPLAY_WATCHDOG'): Promise<void> {
    await this.db.query('SELECT public.server_beat_transient_media_pool_v1($1, $2)', [instanceId, role]);
  }

  async health(): Promise<ReplayHealthRow | null> {
    const [row] = await this.db.query<ReplayHealthRow>('SELECT * FROM public.server_read_transient_media_health_v1()', []);
    return row ?? null;
  }
}
