import { Inject, Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { Readable } from 'node:stream';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { TelemetryService } from '../observability/telemetry.service';
import { PRIVATE_AUDIO_OBJECT_STORE, type PrivateAudioObjectStore } from './private-audio-object.store';
import { fromByteaLiteral } from './reply-speech.repository';

/**
 * RECOVERY-01 Task 11 (migration 0234, permanent voice messages) — the audio of QANDEEL's spoken reply to a voice note
 * leaves PostgreSQL for the private object store, where every voice audio lives, and stays there with its note.
 *
 * The database decides everything: which finished reply may be archived (its note is permanent and readable, it finished
 * at least 20 s ago and is still inside its live window), the key, the upload's two-minute deadline, the exact size the
 * object must have (a 44-byte WAV header and the reply's READY PCM), and what is readable. This side only moves bytes:
 * claim, read the segments, write ONE WAV object, accept. A failed or late upload changes nothing durable; the database
 * re-claims the reply with a fresh key after the deadline and queues the lapsed key for erasure. Nothing is logged but
 * content-free outcomes.
 */
export interface ClaimedArchive {
  readonly replyId: string;
  readonly storageKey: string;
  readonly segmentCount: number;
}

@Injectable()
export class LiveReplyArchive {
  constructor(
    private readonly serverApi: SupabaseServiceRoleApiService,
    @Inject(PRIVATE_AUDIO_OBJECT_STORE) private readonly objects: PrivateAudioObjectStore,
  ) {}

  get configured(): boolean {
    return this.objects.isConfigured();
  }

  async claim(limit: number): Promise<ClaimedArchive[]> {
    const rows = await this.serverApi.rpc<Array<{ reply_id: string; storage_key: string; segment_count: number }>>(
      'server_claim_live_reply_archives_v1', { p_limit: limit });
    if (!Array.isArray(rows)) throw new Error('LIVE_REPLY_ARCHIVE_UNEXPECTED_SHAPE');
    return rows.map((r) => ({ replyId: r.reply_id, storageKey: r.storage_key, segmentCount: Number(r.segment_count) }));
  }

  /** Writes one claimed reply's WAV and asks the database to accept it. STORED, or why not. */
  async archive(claimed: ClaimedArchive, signal: AbortSignal): Promise<string> {
    const parts: Buffer[] = [];
    for (let index = 0; index < claimed.segmentCount; index += 1) {
      const rows = await this.serverApi.rpc<Array<{ pcm: string | null }>>('server_read_live_reply_archive_source_v1', {
        p_reply_id: claimed.replyId, p_storage_key: claimed.storageKey, p_segment_index: index,
      });
      const pcm = Array.isArray(rows) && rows[0] ? fromByteaLiteral(rows[0].pcm) : null;
      if (!pcm) return 'SOURCE_GONE';
      parts.push(pcm);
    }
    const pcm = Buffer.concat(parts);
    const wav = Buffer.concat([wavHeaderOf(pcm.length), pcm]);
    await this.objects.putStream(claimed.storageKey, 'audio/wav', Readable.from([wav]), wav.length, signal);
    const rows = await this.serverApi.rpc<Array<{ outcome: string }>>('server_accept_live_reply_archive_v1', {
      p_reply_id: claimed.replyId, p_storage_key: claimed.storageKey, p_byte_size: wav.length,
    });
    return Array.isArray(rows) && rows[0] ? rows[0].outcome : 'UNEXPECTED';
  }

  /** The owner's archived reply as one WAV, or null when it is not archived (or no longer readable with its note). */
  async read(userId: string, replyId: string, signal: AbortSignal): Promise<Buffer | null> {
    const rows = await this.serverApi.rpc<Array<{ storage_key: string; byte_size: number | string }>>(
      'server_read_live_reply_archive_v1', { p_user_id: userId, p_reply_id: replyId });
    if (!Array.isArray(rows)) throw new Error('LIVE_REPLY_ARCHIVE_UNEXPECTED_SHAPE');
    const row = rows[0];
    if (!row) return null;
    const body = await this.objects.getRange(row.storage_key, null, signal);
    if (!body) return null;
    const chunks: Buffer[] = [];
    for await (const chunk of body) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
    const wav = Buffer.concat(chunks);
    return wav.length === Number(row.byte_size) ? wav : null;
  }

  /** The Fast Voice Path's own sweep (0188): expired leases settled, expired unarchived replies and their PCM deleted. */
  async sweep(limit: number): Promise<number> {
    const rows = await this.serverApi.rpc<Array<{ leases_expired: number; replies_deleted: number; live_notes_closed: number }>>(
      'server_sweep_fast_voice_v1', { p_limit: limit });
    const row = Array.isArray(rows) ? rows[0] : undefined;
    return row ? Number(row.leases_expired) + Number(row.replies_deleted) + Number(row.live_notes_closed) : 0;
  }
}

/** A WAV header for 24 kHz mono 16-bit PCM of a known length (the live reply's format). */
export function wavHeaderOf(dataBytes: number): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + dataBytes, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(24_000, 24);
  h.writeUInt32LE(48_000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(dataBytes, 40);
  return h;
}

const POLL_MS = 10_000;
const CLAIM_LIMIT = 5;
const SWEEP_LIMIT = 100;
const UPLOAD_BUDGET_MS = 90_000;

/**
 * The archive worker: one cycle at a time, a timer that never keeps the process alive, off under tests, when the server
 * authority or the object store is not configured, or by VOICE_REPLY_ARCHIVE_DISABLED. Each cycle first runs the Fast
 * Voice Path's sweep (0188 left it without a caller), then archives up to five finished replies. Never throws.
 */
@Injectable()
export class LiveReplyArchiveWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly archive: LiveReplyArchive, @Optional() private readonly telemetry?: TelemetryService) {}

  get enabled(): boolean {
    return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) && process.env.NODE_ENV !== 'test'
      && process.env.VOICE_REPLY_ARCHIVE_DISABLED !== 'true' && this.archive.configured;
  }

  onModuleInit(): void {
    if (!this.enabled) return;
    this.timer = setInterval(() => void this.runOnce(), POLL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async runOnce(): Promise<{ swept: number; stored: number; failed: number }> {
    const result = { swept: 0, stored: 0, failed: 0 };
    if (this.running) return result;
    this.running = true;
    try {
      try {
        result.swept = await this.archive.sweep(SWEEP_LIMIT);
      } catch {
        this.signal('sweep', 'transport_failure');
      }
      let claimed: ClaimedArchive[] = [];
      try {
        claimed = await this.archive.claim(CLAIM_LIMIT);
      } catch {
        this.signal('claim', 'transport_failure');
      }
      for (const item of claimed) {
        try {
          const outcome = await this.archive.archive(item, AbortSignal.timeout(UPLOAD_BUDGET_MS));
          if (outcome === 'STORED') result.stored += 1;
          else result.failed += 1;
          this.signal('archive', outcome.toLowerCase());
        } catch {
          result.failed += 1;
          this.signal('archive', 'failure');
        }
      }
    } finally {
      this.running = false;
    }
    return result;
  }

  private signal(op: string, outcome: string): void {
    try {
      this.telemetry?.recordOperationalOutcome('VOICE_LIVE_REPLY', op, outcome);
    } catch {
      // Observability is best-effort.
    }
  }
}
