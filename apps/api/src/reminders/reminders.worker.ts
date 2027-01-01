import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { classifyOperationalFailure } from '../observability/operational-failure';
import { TelemetryService } from '../observability/telemetry.service';

/** How late a reminder can be by this timer alone. One indexed question to the database; nothing else is asked when none is due. */
export const REMINDERS_POLL_MS = 5_000;
const BATCH = 200;

/**
 * R3 WP5 (0340) — asks the database, on its own timer, for every reminder whose moment has come. The database tells each once and in one transaction, so any
 * number of servers may ask, and one that stops loses none: what came due meanwhile is told at the next ask, with its own time when it is late.
 */
@Injectable()
export class RemindersWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | null = null;

  constructor(private readonly server: SupabaseServiceRoleApiService, private readonly telemetry: TelemetryService) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
    this.timer = setInterval(() => void this.runOnce(), REMINDERS_POLL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  /** Never throws; one at a time; a full batch is followed by the next at once. */
  runOnce(): Promise<void> {
    return (this.running ??= this.fire().finally(() => { this.running = null; }));
  }

  private async fire(): Promise<void> {
    try {
      for (;;) {
        const row = (await this.server.rpc<{ fired: number; late: number; failed: number }[]>('server_fire_due_reminders_v1', { p_limit: BATCH }))[0];
        if (!row) throw new Error('REMINDERS_ANSWER_INVALID');
        if (row.fired > 0) this.telemetry.recordOperationalOutcome('REMINDERS', 'arrive', row.late > 0 ? 'late' : 'success');
        if (row.failed > 0) this.telemetry.recordOperationalOutcome('REMINDERS', 'arrive', 'deferred');
        if (row.fired + row.failed < BATCH) return;
      }
    } catch (error) {
      this.telemetry.recordOperationalOutcome('REMINDERS', 'arrive', classifyOperationalFailure(error) === 'TRANSPORT' ? 'transport_failure' : 'integrity_failure');
    }
  }
}
