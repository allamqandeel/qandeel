import { Inject, Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { TelemetryService } from '../observability/telemetry.service';
import { runWithAiUsageAttribution, type AiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import { POST_RESPONSE_REDIS_CONSUMER, type PostResponseRedisConsumer } from './post-response-intelligence.types';
import { POST_RESPONSE_BACKGROUND_GATE, type PostResponseBackgroundGate } from '../live-analysis/post-response-background-gate';

/**
 * CTKL-01 F-7: how often the entries a cycle holds are refreshed while it works on them - a third of the unchanged 30 s
 * stale-idle window of `RedisPostResponseConsumer.reclaim()`, so a live consumer's entry is never idle long enough to be
 * taken as abandoned, and a dead consumer (which refreshes nothing) is still reclaimed after the window.
 */
export const POST_RESPONSE_HEARTBEAT_MS = 10_000;

@Injectable()
export class PostResponseIntelligenceConsumerService implements OnModuleInit, OnModuleDestroy {
  private stopped = false;
  private task: Promise<void> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private resumeRetry: (() => void) | undefined;
  private readonly retryDelayMs = boundedRetryDelay(process.env.POST_RESPONSE_REDIS_RETRY_MS);
  // S8B-05 CP3 (v1.1 §1.6, A1 §3): each delivery enters the shared background work first (the session's semantic lease
  // while a call is live or analyzed, then one shared permit); one not entered in time is left pending for reclaim.
  constructor(@Inject(POST_RESPONSE_REDIS_CONSUMER) private readonly redis: PostResponseRedisConsumer, private readonly dispatcher: PostResponseIntelligenceDispatcherService,@Optional()private readonly telemetry?:TelemetryService,@Optional()@Inject(POST_RESPONSE_BACKGROUND_GATE)private readonly backgroundGate?:PostResponseBackgroundGate) {}
  onModuleInit(): void { if (this.redis.enabled && process.env.NODE_ENV !== 'test') this.task = this.run(); }
  async onModuleDestroy(): Promise<void> { this.stopped = true; this.interruptRetry(); await this.redis.close().catch(() => undefined); await this.task?.catch(() => undefined); await this.redis.close().catch(() => undefined); }
  private async run(): Promise<void> {
    while (!this.stopped) {
      try {
        await this.redis.connect();
        this.telemetry?.recordPostResponseDispatch('connect','success');
        if (this.stopped) break;
        while (!this.stopped) await this.cycle();
      } catch {
        this.telemetry?.recordPostResponseDispatch('connect','failure');
        await this.redis.close().catch(() => undefined);
        if (!this.stopped) await this.waitForRetry();
      }
    }
  }
  // CTKL-01 F-7: ONE new entry per read (plus at most one reclaimed), and every entry the cycle holds and has not finished
  // is refreshed - only while this consumer still owns it - until the cycle is done with it, so nothing in progress or
  // waiting here ages into "abandoned". The entry's ownership is checked again right before its work starts, and the ACK
  // is accepted only from its owner: a consumer that stalled past the window and lost the entry starts nothing for it and
  // acknowledges nothing for it. Its dispatch, if one was already running, meets the second fence in the durable ledger
  // (one execution per turn; claims only while RUNNING and only once; a CLAIMED effect seen by a redelivery quarantines).
  private async cycle(): Promise<void> {
    const entries = [...await this.redis.reclaim(), ...await this.redis.read(1)];
    this.telemetry?.recordPostResponseDispatch('reclaim','success');this.telemetry?.recordPostResponseDispatch('read','success');
    const held = new Set(entries.map(entry => entry.id));
    const heartbeat = this.heartbeat(held);
    try {
      for (const entry of entries) {
        try {
          if (!await this.redis.touch(entry.id)) { this.telemetry?.recordPostResponseDispatch('event','ownership_lost'); continue; }
          const entered = this.backgroundGate ? await this.backgroundGate.enter(entry.envelope) : null;
          if (this.backgroundGate && !entered) { this.telemetry?.recordPostResponseDispatch('event','deferred'); continue; }
          try { if (await withPostResponseAiUsageAttribution(entry.envelope, () => this.dispatcher.dispatch(entry.envelope))){this.telemetry?.recordPostResponseDispatch('event','terminal');this.telemetry?.recordPostResponseDispatch('ack',await this.redis.ack(entry.id)?'success':'ownership_lost');} }
          finally { await entered?.release(); }
        }
        catch { /* The pending entry is left for bounded reclaim after a transient failure. */ }
        finally { held.delete(entry.id); await heartbeat.settled(); }
      }
    } finally { await heartbeat.stop(); }
  }
  /**
   * CTKL-01 F-7: the fenced refresh of the entries a cycle still holds. One beat at a time; an entry the cycle has finished
   * with is never refreshed again (the cycle awaits a beat already in flight before it moves on), and the beat never
   * outlives the cycle (stopped and settled in its finally).
   */
  private heartbeat(held: Set<string>): { settled(): Promise<void>; stop(): Promise<void> } {
    let beat: Promise<void> = Promise.resolve();
    if (held.size === 0) return { settled: () => beat, stop: () => beat };
    let beating = false;
    const timer = setInterval(() => {
      if (beating) return;
      beating = true;
      beat = (async () => {
        for (const id of [...held]) {
          if (!held.has(id)) continue;
          // false: another consumer legitimately owns it now - stop refreshing it. A transport failure is retried next beat.
          try { if (!await this.redis.touch(id)) held.delete(id); } catch { /* next beat */ }
        }
      })().finally(() => { beating = false; });
    }, POST_RESPONSE_HEARTBEAT_MS);
    timer.unref?.();
    return { settled: () => beat, stop: () => { clearInterval(timer); return beat; } };
  }
  private waitForRetry(): Promise<void> { return new Promise(resolve => { this.resumeRetry = resolve; this.retryTimer = setTimeout(() => this.interruptRetry(), this.retryDelayMs); }); }
  private interruptRetry(): void { if (this.retryTimer) clearTimeout(this.retryTimer); this.retryTimer = undefined; const resume = this.resumeRetry; this.resumeRetry = undefined; resume?.(); }
}

/**
 * AI-COST-01: the post-response provider attempts of one delivery are charged to the event's subject. The dispatcher
 * reaches a provider only after the canonical authority has verified that exact subject owns the session and turn, and
 * the ledger's begin command checks the session and turn against the account again; an envelope that names no valid
 * subject opens no scope, so any provider attempt it could reach is refused before it starts.
 */
export function withPostResponseAiUsageAttribution<T>(envelope: string, work: () => Promise<T>): Promise<T> {
  let attribution: AiUsageAttribution | undefined;
  try {
    const event = JSON.parse(envelope) as { subject_user_id?: unknown; subject_session_id?: unknown; subject_turn_id?: unknown; payload?: { processing_path?: unknown } };
    const path = event?.payload?.processing_path;
    // The identities are validated by runWithAiUsageAttribution itself, which opens no scope for a non-UUID value.
    if (typeof event?.subject_user_id === 'string' && typeof event.subject_session_id === 'string' && typeof event.subject_turn_id === 'string') {
      attribution = {
        userId: event.subject_user_id, sessionId: event.subject_session_id, sourceTurnId: event.subject_turn_id,
        ...(path === 'FAST' || path === 'DEEP' ? { processingPath: path } : {}),
      };
    }
  } catch {
    attribution = undefined;
  }
  return attribution ? runWithAiUsageAttribution(attribution, work) : work();
}

function boundedRetryDelay(value:string|undefined):number{const parsed=Number(value);return Number.isFinite(parsed)?Math.min(30_000,Math.max(100,Math.trunc(parsed))):1_000;}
