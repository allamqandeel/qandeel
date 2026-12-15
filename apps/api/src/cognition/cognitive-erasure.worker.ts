import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { personCachePurge } from './person-cache-purge';

/**
 * Default cadence of the pass. An implementation detail, not Product authority: it keeps the erasure well inside the
 * contract's bound (§4.6: within one hour of the deletion; OD-1: the 30-day erasure once due).
 */
export const COGNITIVE_ERASURE_DEFAULT_POLL_MS = 300_000;
/** Runs taken per cycle, and passes given to one run per cycle (each pass is one bounded database transaction). */
const BATCH = 20;
const PASSES_PER_RUN = 8;
/** Steps per pass: the whole fixed order (migration 0237: 11 steps), so a small erasure finishes in one pass. */
const STEP_BUDGET = 11;
/** One pass deletes in bulk under the person's lock; it is bounded by the database (2 s lock wait), not by 5 s. */
const PASS_TIMEOUT_MS = 60_000;

export type CognitiveErasureOutcome = 'ERASED' | 'BLOCKED' | 'IN_PROGRESS' | 'CANCELLED' | 'ALREADY_FINISHED' | 'RETRY' | 'UNKNOWN_RUN';
export interface CognitiveErasureCycle {
  readonly claimed: number;
  readonly erased: number;
  readonly blocked: number;
  readonly cancelled: number;
  readonly unfinished: number;
  readonly failed: number;
}
const OUTCOMES: readonly string[] = ['ERASED', 'BLOCKED', 'IN_PROGRESS', 'CANCELLED', 'ALREADY_FINISHED', 'RETRY', 'UNKNOWN_RUN'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * INTEL-SEMANTIC-REVIEW-01 (ARC 1 stage 1, WP1.0, migration 0237) - the governed erasure of barred knowledge, driven on a
 * timer in the shape of the Privacy & Data pass (PrivacyMaintenanceWorker): one single-flight cycle, nothing wider.
 *
 * Each cycle asks the database to schedule the persons whose withdrawal is 30 days old and not renewed (OD-1) and lists the
 * open erasures (those, and the person's own deletions of a Memory, a Reading, a topic or a conversation, recorded by the
 * deletion command itself); then advances each by bounded passes. Every judgement is the database's, under the person's
 * lock: a renewal that committed first cancels the erasure, a contended lock answers RETRY and the next cycle resumes, a
 * crash anywhere leaves a run exactly where its last committed pass left it. Nothing is logged but counts: no person, id
 * or content.
 *
 * ON BY DEFAULT where the server credentials exist (never under tests): the erasure is an obligation (OD-1, §4.6), and the
 * person's withdrawal and deletions it completes are already live. COGNITIVE_ERASURE_DISABLED=true switches it off, the
 * same operator switch the Privacy & Data pass has; COGNITIVE_ERASURE_POLL_MS tunes the cadence (at least 1 s).
 */
@Injectable()
export class CognitiveErasureWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('CognitiveErasure');
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private sweeping = false;
  private stopped = false;

  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  get enabled(): boolean {
    return !!process.env.SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NODE_ENV !== 'test'
      && process.env.COGNITIVE_ERASURE_DISABLED !== 'true';
  }

  onModuleInit(): void {
    if (!this.enabled || this.stopped) return;
    const poll = Number(process.env.COGNITIVE_ERASURE_POLL_MS ?? COGNITIVE_ERASURE_DEFAULT_POLL_MS);
    this.timer = setInterval(() => void this.sweepPersonDeletions().then(() => this.runOnce()), Number.isFinite(poll) && poll >= 1000 ? poll : COGNITIVE_ERASURE_DEFAULT_POLL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /**
   * ISR-01 WP1.0 (migration 0244): the durable retry of the person's own deletion commands. Every committed deletion (a Memory
   * FORGET, conversational or recognised by the capture) whose suppression is not recorded yet - the API's call after the
   * delete failed, timed out or never ran - is recorded now, one (person, turn) at a time, each in its own transaction under
   * that person's lock; the command id is the deletion row's id, so it is the same command, never a second act. Runs before
   * each cycle so the runs it opens are erased by that cycle. Single-flight; never throws; logs counts only.
   */
  async sweepPersonDeletions(): Promise<{ listed: number; recorded: number; failed: number } | null> {
    if (this.sweeping || this.stopped) return null;
    this.sweeping = true;
    const tally = { listed: 0, recorded: 0, failed: 0 };
    try {
      let pending: { user_id: string; source_turn_id: string }[];
      try {
        const rows = await this.serverApi.rpc<{ user_id: string; source_turn_id: string }[]>('server_pending_person_deletions_v1', { p_limit: BATCH });
        pending = (Array.isArray(rows) ? rows : []).filter((r) => UUID.test(r?.user_id ?? '') && UUID.test(r?.source_turn_id ?? ''));
      } catch {
        this.logger.warn('person deletion sweep: the work list is unavailable; the next cycle retries');
        return { ...tally, failed: 1 };
      }
      tally.listed = pending.length;
      for (const item of pending) {
        if (this.stopped) break;
        try {
          const rows = await this.serverApi.rpc<{ outcome: string }[]>('server_record_person_deletions_v1', { p_user_id: item.user_id, p_source_turn_id: item.source_turn_id });
          const list = Array.isArray(rows) ? rows : [];
          if (list.every((r) => r?.outcome === 'SUPPRESSED' || r?.outcome === 'NOTHING_TO_SUPPRESS')) tally.recorded += 1; else tally.failed += 1;
        } catch {
          tally.failed += 1;
        } finally {
          // ISR-01 §4.6 step 6: the swept deletion purges this process's caches of the person too.
          personCachePurge.purgePerson(item.user_id);
        }
      }
      if (tally.failed > 0) this.logger.warn(`person deletion sweep: ${tally.failed} of ${tally.listed} deletions are still pending; the next cycle retries`);
      return tally;
    } finally {
      this.sweeping = false;
    }
  }

  /** One cycle. A cycle already in flight is not doubled; a failure is retried by the next cycle. */
  async runOnce(): Promise<CognitiveErasureCycle | null> {
    if (this.running || this.stopped) return null;
    this.running = true;
    const tally = { claimed: 0, erased: 0, blocked: 0, cancelled: 0, unfinished: 0, failed: 0 };
    try {
      let runs: string[];
      try {
        const rows = await this.serverApi.rpc<{ run_id: string }[]>('server_claim_cognitive_erasures_v1', { p_limit: BATCH });
        runs = (Array.isArray(rows) ? rows : []).map((r) => r.run_id).filter((id) => typeof id === 'string' && UUID.test(id));
      } catch {
        this.logger.warn('cognitive erasure: the work list is unavailable; the next cycle retries');
        return { ...tally, failed: 1 };
      }
      tally.claimed = runs.length;
      for (const run of runs) {
        if (this.stopped) break;
        const outcome = await this.advance(run);
        if (outcome === 'ERASED' || outcome === 'ALREADY_FINISHED') tally.erased += 1;
        else if (outcome === 'BLOCKED') tally.blocked += 1;
        else if (outcome === 'CANCELLED') tally.cancelled += 1;
        else if (outcome === 'FAILED') tally.failed += 1;
        else tally.unfinished += 1;
      }
      if (tally.failed > 0) this.logger.warn(`cognitive erasure: ${tally.failed} of ${tally.claimed} erasures failed this cycle; the next cycle resumes them`);
      return tally;
    } finally {
      this.running = false;
    }
  }

  /** Bounded passes of one run until the database says it is done (or the cycle's share is used up). */
  private async advance(run: string): Promise<CognitiveErasureOutcome | 'FAILED'> {
    let outcome: CognitiveErasureOutcome = 'IN_PROGRESS';
    for (let pass = 0; pass < PASSES_PER_RUN && outcome === 'IN_PROGRESS' && !this.stopped; pass += 1) {
      try {
        const rows = await this.serverApi.rpc<{ outcome: string }[]>('server_erase_cognitive_run_v1', { p_run_id: run, p_step_budget: STEP_BUDGET },
          { timeoutMs: PASS_TIMEOUT_MS });
        const answer = Array.isArray(rows) ? rows[0]?.outcome : undefined;
        if (typeof answer !== 'string' || !OUTCOMES.includes(answer)) return 'FAILED';
        outcome = answer as CognitiveErasureOutcome;
      } catch {
        return 'FAILED';
      }
    }
    return outcome;
  }
}
