import { personCachePurge } from '../cognition/person-cache-purge';
import { Inject, Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { TelemetryService } from '../observability/telemetry.service';
import { runWithAiUsageAttribution, type AiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import { POST_RESPONSE_FRONTIER_RECOVERY, POST_RESPONSE_READINESS, POST_RESPONSE_REDIS_CONSUMER, UnavailableFrontierRecovery, type FrontierRecoveryOutcome, type FrontierRecoveryPort, type PostResponseFrontierFinal, type PostResponseReadinessPort, type PostResponseRedisConsumer, type RedisRuntimeEventEntry } from './post-response-intelligence.types';
import { POST_RESPONSE_BACKGROUND_GATE, type PostResponseBackgroundEntry, type PostResponseBackgroundGate } from '../live-analysis/post-response-background-gate';

/**
 * CTKL-01 F-7: how often EVERY entry this consumer holds (waiting, ready or running) is refreshed - a third of the
 * unchanged 30 s stale-idle window of `RedisPostResponseConsumer.reclaim()`, so a live consumer's entry is never idle long
 * enough to be taken as abandoned, and a dead consumer (which refreshes nothing) is still reclaimed after the window.
 */
export const POST_RESPONSE_HEARTBEAT_MS = 10_000;
/** CTKL-01 AEA (S3): a delivery that may not start yet is re-checked after 500 ms, doubling to at most 8 s. */
export const POST_RESPONSE_READINESS_POLICY = Object.freeze({ firstBackoffMs: 500, maxBackoffMs: 8_000 });
/**
 * CTKL-01 AEA (S1; the Product Owner's decision of 2026-12-05 keeps today's failure semantics): a non-terminal dispatch
 * (or a failure) is retried in-process after a FIXED 30 s - exactly the cadence of the 30 s reclaim it replaces. Each
 * retry is a new delivery to the unchanged 0022 ledger, so a genuine failure still quarantines at its fifth attempt
 * (MAX_ATTEMPTS) after 4 x 30 s = 120 s of recovery time, as today - never sooner. Not-ready waits consume no attempt.
 */
export const POST_RESPONSE_RETRY_POLICY = Object.freeze({ firstBackoffMs: 30_000, maxBackoffMs: 30_000 });
export const POST_RESPONSE_CONCURRENCY_DEFAULT = 4;
/**
 * CTKL-01 AEA Addendum A-7 with the Product Owner's clarification of 2026-12-05: how long a delivery whose source frontier
 * is NOT_ESTABLISHED (nothing durable pending) waits before the FrontierRecoveryPort is asked to recover it -
 * POST_RESPONSE_FRONTIER_WAIT_CEILING_MS, default 150 000 ms (today's give-up point: 5 deliveries x the 30 s reclaim
 * window before MAX_ATTEMPTS). Reaching it ends nothing: the port is asked once per crossing and the entry keeps waiting
 * with readiness re-checks (the next crossing is one ceiling later). It counts only NOT_ESTABLISHED time, from this
 * entry's first NOT_ESTABLISHED answer IN THIS PROCESS (then from its last crossing): a pending-predecessor answer pauses
 * it, a PENDING answer (a live item now exists) resets it, and a redelivery to another process (or after the hold let it
 * go) starts it again. A PENDING frontier and a pending predecessor have no ceiling of their own.
 */
export const POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT = 150_000;
export function postResponseFrontierWaitCeilingMs(value: string | undefined = process.env.POST_RESPONSE_FRONTIER_WAIT_CEILING_MS): number {
  if (value === undefined || value.trim() === '') return POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT;
}
type WaitReason = 'predecessor' | 'pending' | 'not_established';

/** CTKL-01 AEA (S1): how many dispatches one process runs at once - POST_RESPONSE_CONCURRENCY, default 4, bounded 1..16. */
export function postResponseConcurrency(value: string | undefined = process.env.POST_RESPONSE_CONCURRENCY): number {
  if (value === undefined || value.trim() === '') return POST_RESPONSE_CONCURRENCY_DEFAULT;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(16, Math.max(1, Math.trunc(parsed))) : POST_RESPONSE_CONCURRENCY_DEFAULT;
}
export const POST_RESPONSE_HOLD_LIMIT_DEFAULT = 64;
export const POST_RESPONSE_USER_HOLD_LIMIT_DEFAULT = 4;
/**
 * CTKL-01 AEA (measurement defect 1, cross-user head-of-line blocking): how many entries one process holds at most, all users
 * together - POST_RESPONSE_HOLD_LIMIT, default 64, bounded 8..256. It replaces the hold of 2 x concurrency, which one user's
 * waiting backlog could fill so that another user's ready turn was not even read. Derivation (B2 sweep, MODELLED, measurement
 * v2): below capacity the hold must exceed the peak outstanding entries of one instance (21 at 4 users / 1 instance) or entries
 * wait out the reclaim; 16 is too small, every value from 32 sends none back. 64 keeps a 2x margin; an entry id costs bytes.
 * Near or over capacity no value is fair - that residual is capacity (K x instances), not this bound.
 */
export function postResponseHoldLimit(value: string | undefined = process.env.POST_RESPONSE_HOLD_LIMIT): number {
  return boundedInteger(value, POST_RESPONSE_HOLD_LIMIT_DEFAULT, 8, 256);
}
/**
 * CTKL-01 AEA (measurement defect 1; B2 of the Task 6 completion): the share of a FULL hold one user keeps -
 * POST_RESPONSE_USER_HOLD_LIMIT, default 4, bounded 1..32. It applies only under pressure: while the hold has room nothing is
 * ever let go (no entry waits out the 30 s reclaim at ordinary loads). When the hold is full and another entry must be read,
 * the user holding the most entries, if over this share, lets go of its newest entry that no other held entry of theirs waits
 * for (not acknowledged; it returns through the 30 s reclaim), so no user's backlog can take the room of the others.
 * Derivation (MODELLED, measurement v2): a let-go entry stays off its user's critical path while the entries the user keeps
 * take longer than the reclaim window, i.e. share x the shortest execution (about 7.6 s) >= 30 s, so share >= 4.
 */
export function postResponseUserHoldLimit(value: string | undefined = process.env.POST_RESPONSE_USER_HOLD_LIMIT): number {
  return boundedInteger(value, POST_RESPONSE_USER_HOLD_LIMIT_DEFAULT, 1, 32);
}
function boundedInteger(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.trunc(parsed))) : fallback;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

interface DeliverySubject { readonly userId: string; readonly sessionId: string; readonly turnId: string }
interface HeldEntry {
  readonly id: string;
  readonly envelope: string;
  /** The subject's user (one dispatch per user per process), or this entry alone when the envelope names no valid user. */
  readonly lane: string;
  /** Present only for a ConversationTurnCompleted naming valid user, session and turn ids: what readiness is asked about. */
  readonly subject: DeliverySubject | null;
  /** NEW: never checked; NOT_READY: waiting on its frontier, a predecessor or a permit; RETRY: after a non-terminal dispatch. */
  kind: 'NEW' | 'NOT_READY' | 'RETRY';
  dueAt: number;
  readinessBackoffMs: number;
  retryBackoffMs: number;
  running: boolean;
  /** Ownership was lost: never refreshed, never re-dispatched (its ACK, if it gets that far, is refused by the fence). */
  lost: boolean;
  /** False from the moment its ACK starts: it is never refreshed after it was acknowledged. */
  refreshing: boolean;
  /** NOT_ESTABLISHED time counted towards the ceiling (since the first such answer here, or the last crossing). */
  notEstablishedMs: number;
  /** The last NOT_ESTABLISHED answer while counting; null while paused (a predecessor answer) or reset (PENDING). */
  notEstablishedAt: number | null;
  /** The pending predecessor of the last readiness answer (the valve releases only an entry whose predecessor is not held). */
  pendingPredecessorTurnId: string | null;
  /** The wait in progress (telemetry): why it waits now, and since when it has been waiting. */
  waitReason: WaitReason | null;
  waitStartedAt: number;
  /** Set by the last readiness answer: NEVER only - the dispatch carries it. */
  frontierFinal: PostResponseFrontierFinal | null;
}

/**
 * CTKL-01 Analysis Execution Architecture (Product Owner decision "Live Intelligence & Analysis Execution Recovery",
 * 2026-12-05; S1 + S3 + M3, with F-7 kept): concurrent intelligence execution with ordered, causally safe persistence.
 *
 *  - Bounded and fair: at most POST_RESPONSE_CONCURRENCY dispatches at once, at most one per user in this process (the
 *    user's LANE), users served round-robin among ready lanes; at most POST_RESPONSE_HOLD_LIMIT entries held (it reads only
 *    what it can hold). Only when the hold is FULL does the user holding the most entries, if over POST_RESPONSE_USER_HOLD_LIMIT,
 *    let go of its NEWEST entry that no other held entry of that user waits for (not acknowledged; event 'user_hold_released',
 *    no ids; it comes back through the 30 s reclaim) - so a user's predecessor is always kept, one user's backlog never blocks
 *    another user, and at ordinary loads no entry ever waits out the reclaim window.
 *  - Readiness before acquire: right before a dispatch the entry's ownership is checked (fenced touch) and the database
 *    is asked whether it may start (`server_post_response_readiness_v1`). A pending predecessor (an earlier turn of the
 *    same user still pending), a PENDING frontier or a NOT_ESTABLISHED frontier means NOT READY: nothing is acquired, no
 *    attempt is consumed, the entry stays held and refreshed and is re-checked with a bounded backoff, and at once when a
 *    dispatch of the same user finishes - locally, or on ANY instance (its owner publishes the user's id on
 *    POST_RESPONSE_LANE_DONE_CHANNEL after the fenced ACK; the backoff stays the fallback, the valve the last resort). None of these waits has an end of its own: a NOT_ESTABLISHED wait asks the
 *    FrontierRecoveryPort each time it crosses POST_RESPONSE_FRONTIER_WAIT_CEILING_MS and keeps waiting. NEVER (the
 *    permanent failure) dispatches at once with the frontier FINAL (Addendum A-4): the dispatcher runs every
 *    frontier-independent stage and ends SKIPPED / FRONTIER_NOT_ESTABLISHED if it is still not established. The
 *    predecessor rule is the cross-instance order; within this process a lane runs its FIRST READY entry, so an event
 *    published out of order never waits behind its own successor. A full hold in which every entry waits lets go of its
 *    newest entry whose predecessor is not held here (not acknowledged; reclaimed after 30 s), so the predecessor can be read.
 *  - The dispatch runs inside the AI-COST-01 attribution and takes NO session lease (CTKL-01 Addendum D: the analysis
 *    commits revalidate exactly their inputs, 0222, so no post-response write can make them stale). A permit not granted
 *    is retried in-process;
 *    a terminal dispatch is acknowledged as owner (F-7 fenced ACK); a non-terminal one is retried after a fixed 30 s.
 *  - F-7: every held entry is refreshed every POST_RESPONSE_HEARTBEAT_MS only while this consumer owns it; an entry whose
 *    ownership was lost is dropped silently. The 30 s reclaim stays for the entries of dead consumers; a consumer whose
 *    death is PROVEN (its named connection seen live, then closed - Task 6 OC stream A) is taken over at once instead.
 */
@Injectable()
export class PostResponseIntelligenceConsumerService implements OnModuleInit, OnModuleDestroy {
  private stopped = false;
  private task: Promise<void> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private resumeRetry: (() => void) | undefined;
  private readonly retryDelayMs = boundedRetryDelay(process.env.POST_RESPONSE_REDIS_RETRY_MS);
  private readonly concurrency = postResponseConcurrency();
  private readonly capacity = postResponseHoldLimit();
  private readonly userHoldLimit = postResponseUserHoldLimit();
  private readonly frontierWaitCeilingMs = postResponseFrontierWaitCeilingMs();
  private readonly held = new Map<string, HeldEntry>();
  private readonly busyLanes = new Set<string>();
  private readonly attempts = new Set<Promise<void>>();
  private lastLane: string | undefined;
  private scheduleQueued = false;
  private scheduleTimer: ReturnType<typeof setTimeout> | undefined;
  private roomWaiter: (() => void) | undefined;
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  private beating = false;
  private beat: Promise<void> = Promise.resolve();
  constructor(
    @Inject(POST_RESPONSE_REDIS_CONSUMER) private readonly redis: PostResponseRedisConsumer,
    private readonly dispatcher: PostResponseIntelligenceDispatcherService,
    @Optional() private readonly telemetry: TelemetryService | undefined,
    @Optional() @Inject(POST_RESPONSE_BACKGROUND_GATE) private readonly backgroundGate: PostResponseBackgroundGate | undefined,
    @Inject(POST_RESPONSE_READINESS) private readonly readiness: PostResponseReadinessPort,
    @Optional() @Inject(POST_RESPONSE_FRONTIER_RECOVERY) private readonly frontierRecovery: FrontierRecoveryPort = new UnavailableFrontierRecovery(),
  ) {}
  onModuleInit(): void { if (this.redis.enabled && process.env.NODE_ENV !== 'test') this.task = this.run(); }
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    this.redis.setLaneDoneHandler?.(undefined);
    this.redis.setPersonEndedHandler?.(undefined);
    personCachePurge.tellOthers(undefined);
    this.interruptRetry();
    if (this.scheduleTimer) clearTimeout(this.scheduleTimer);
    this.scheduleTimer = undefined;
    this.openRoom();
    // A dispatch already running finishes (and acknowledges) first; nothing new starts after the stop.
    await Promise.allSettled([...this.attempts]);
    await this.redis.close().catch(() => undefined);
    await this.task?.catch(() => undefined);
    await this.stopHeartbeat();
    await this.redis.close().catch(() => undefined);
  }
  private async run(): Promise<void> {
    // Defect 2: the subscription is opened by the adapter with each connection and closed with it.
    if (!this.stopped) {
      this.redis.setLaneDoneHandler?.(userId => this.laneDone(userId));
      // 0323: what a person takes back is told to the other instances over the same connections.
      this.redis.setPersonEndedHandler?.(userId => { personCachePurge.endedElsewhere(userId); });
      personCachePurge.tellOthers(userId => { void this.redis.publishPersonEnded?.(userId)?.catch(() => undefined); });
    }
    while (!this.stopped) {
      try {
        await this.redis.connect();
        this.telemetry?.recordPostResponseDispatch('connect','success');
        if (this.stopped) break;
        while (!this.stopped) await this.fill();
      } catch {
        this.telemetry?.recordPostResponseDispatch('connect','failure');
        await this.redis.close().catch(() => undefined);
        if (!this.stopped) await this.waitForRetry();
      }
    }
  }
  /**
   * Reads only what it can hold: at most one reclaimed entry (XAUTOCLAIM COUNT 1) plus new entries up to the free room. A full
   * hold first asks the user holding the most entries to give up one if over its share (B2: pressure only), then waits for room.
   */
  private async fill(): Promise<void> {
    if (this.held.size >= this.capacity) this.relieveFullHold();
    await this.waitForRoom();
    if (this.stopped) return;
    const reclaimed = await this.redis.reclaim();
    this.telemetry?.recordPostResponseDispatch('reclaim','success');
    this.admit(reclaimed);
    const room = this.capacity - this.held.size;
    if (room <= 0 || this.stopped) return;
    const read = await this.redis.read(room);
    this.telemetry?.recordPostResponseDispatch('read','success');
    this.admit(read);
  }
  private admit(entries: readonly RedisRuntimeEventEntry[]): void {
    for (const entry of entries) {
      // An entry already held here (a self-reclaim) stays as it is; nothing is admitted after the stop.
      if (this.stopped || this.held.has(entry.id)) continue;
      const parsed = parseDelivery(entry.envelope);
      const lane = parsed.userId ?? `entry:${entry.id}`;
      this.held.set(entry.id, {
        id: entry.id, envelope: entry.envelope, lane, subject: parsed.subject,
        kind: 'NEW', dueAt: 0, readinessBackoffMs: POST_RESPONSE_READINESS_POLICY.firstBackoffMs,
        retryBackoffMs: POST_RESPONSE_RETRY_POLICY.firstBackoffMs, running: false, lost: false, refreshing: true,
        notEstablishedMs: 0, notEstablishedAt: null, pendingPredecessorTurnId: null, waitReason: null, waitStartedAt: 0, frontierFinal: null,
      });
    }
    if (this.held.size > 0) this.ensureHeartbeat();
    this.wake();
  }
  /**
   * Defect 1 under pressure only (B2): the hold is full and the reader needs room. The user holding the MOST entries, when over
   * POST_RESPONSE_USER_HOLD_LIMIT, gets ONE entry let go - not acknowledged, so it stays pending and comes back through the
   * normal 30 s reclaim - so another user's entry can be read. Never a running entry, and never one another held entry of this
   * user is known to wait for (its pending predecessor), so a predecessor read late (an out-of-order publication, or one
   * reclaimed from a dead owner) is kept and the successor it unblocks is let go instead: the held entries of a user are always
   * the ones that can run first. While the hold has room nothing is let go.
   */
  private relieveFullHold(): void {
    const byLane = new Map<string, HeldEntry[]>();
    for (const entry of this.held.values()) { const own = byLane.get(entry.lane); if (own) own.push(entry); else byLane.set(entry.lane, [entry]); }
    let own: HeldEntry[] | undefined;
    for (const entries of byLane.values()) if (!own || entries.length > own.length) own = entries;
    if (!own || own.length <= this.userHoldLimit) return;
    const awaited = new Set(own.map(entry => entry.pendingPredecessorTurnId).filter((turnId): turnId is string => turnId !== null));
    let candidate: HeldEntry | undefined;
    for (const entry of own) {
      if (entry.running || (entry.subject && awaited.has(entry.subject.turnId))) continue;
      if (!candidate || byStreamOrder(entry, candidate) > 0) candidate = entry;
    }
    if (!candidate) return;
    this.telemetry?.recordPostResponseDispatch('event','user_hold_released');
    this.drop(candidate);
  }
  /** Defect 2: a dispatch of this user finished on SOME instance (fenced ACK): the user's waiting entries are re-checked at once. */
  private laneDone(userId: string): void {
    if (this.stopped) return;
    this.recheckLane(userId);
    this.wake();
  }
  /** Schedules on a later microtask, once: a finishing attempt never re-enters the scheduler synchronously. */
  private wake(): void {
    if (this.scheduleQueued || this.stopped) return;
    this.scheduleQueued = true;
    void Promise.resolve().then(() => { this.scheduleQueued = false; this.schedule(); });
  }
  private schedule(): void {
    if (this.stopped) return;
    if (this.scheduleTimer) clearTimeout(this.scheduleTimer);
    this.scheduleTimer = undefined;
    const now = Date.now();
    const lanes = new Map<string, HeldEntry[]>();
    for (const entry of this.held.values()) {
      if (entry.running || entry.lost) continue;
      const lane = lanes.get(entry.lane);
      if (lane) lane.push(entry); else lanes.set(entry.lane, [entry]);
    }
    // Round-robin: start after the lane that was served last.
    const keys = [...lanes.keys()];
    const after = this.lastLane === undefined ? -1 : keys.indexOf(this.lastLane);
    const order = [...keys.slice(after + 1), ...keys.slice(0, after + 1)];
    let nextDue = Number.POSITIVE_INFINITY;
    let startable = false;
    for (const key of order) {
      if (this.busyLanes.has(key)) continue;
      const entries = lanes.get(key)!.sort(byStreamOrder);
      const due = entries.filter(entry => entry.dueAt <= now);
      if (due.length === 0) { nextDue = Math.min(nextDue, ...entries.map(entry => entry.dueAt)); continue; }
      startable = true;
      if (this.busyLanes.size >= this.concurrency) continue; // a finishing attempt wakes the scheduler again
      this.busyLanes.add(key);
      this.lastLane = key;
      const attempt: Promise<void> = this.attempt(key, due).catch(() => undefined).finally(() => {
        this.attempts.delete(attempt);
        this.busyLanes.delete(key);
        this.wake();
      });
      this.attempts.add(attempt);
    }
    if (!startable) this.releaseOneIfBlocked();
    if (Number.isFinite(nextDue)) {
      this.scheduleTimer = setTimeout(() => { this.scheduleTimer = undefined; this.wake(); }, Math.max(0, nextDue - now));
      this.scheduleTimer.unref?.();
    }
  }
  /**
   * The lane's FIRST READY due entry runs; the ones before it that may not start yet wait with their backoff. One dispatch
   * per lane attempt (one per user), then the user's other held entries are re-checked at once.
   */
  private async attempt(lane: string, due: readonly HeldEntry[]): Promise<void> {
    for (const entry of due) {
      if (this.stopped) return;
      if (!this.held.has(entry.id) || entry.lost || entry.running) continue;
      const verdict = await this.check(entry);
      if (this.stopped) return;
      // Let go while it was being checked (the per-user hold limit): it belongs to the reclaim now.
      if (!this.held.has(entry.id)) continue;
      if (verdict === 'GONE') { this.drop(entry); continue; }
      if (verdict === 'WAIT') { this.notReady(entry); continue; }
      if (await this.execute(entry)) this.recheckLane(lane);
      return;
    }
  }
  /** Ownership first (the fenced touch), then readiness. A transport failure of either is "not yet", never a start. */
  private async check(entry: HeldEntry): Promise<'READY' | 'WAIT' | 'GONE'> {
    try {
      if (!await this.redis.touch(entry.id)) { this.telemetry?.recordPostResponseDispatch('event','ownership_lost'); return 'GONE'; }
    } catch {
      return 'WAIT';
    }
    // An envelope with no readable subject goes straight to the dispatcher, which refuses it on its own terms (as before).
    if (!entry.subject) return 'READY';
    let answer;
    try {
      answer = await this.readiness.readiness(entry.subject.userId, entry.subject.sessionId, entry.subject.turnId);
    } catch {
      return 'WAIT';
    }
    const now = Date.now();
    entry.frontierFinal = null;
    entry.pendingPredecessorTurnId = answer.pendingPredecessorTurnId;
    // The cross-instance order first: an earlier turn of this user still pending holds it, whatever its own frontier.
    // The NOT_ESTABLISHED ceiling is paused meanwhile (its counted time is kept).
    if (answer.pendingPredecessorTurnId !== null) {
      entry.notEstablishedAt = null;
      return this.waiting(entry, 'predecessor', now);
    }
    switch (answer.frontier) {
      case 'ESTABLISHED':
        this.endWait(entry, 'ready', now);
        return 'READY';
      case 'PENDING':
        // Durable call-analysis work that is guaranteed to resolve to ESTABLISHED or NEVER: no ceiling, and the
        // NOT_ESTABLISHED ceiling starts again from nothing if it is ever answered again.
        entry.notEstablishedMs = 0;
        entry.notEstablishedAt = null;
        return this.waiting(entry, 'pending', now);
      case 'NEVER':
        entry.frontierFinal = 'FRONTIER_NEVER';
        this.endWait(entry, 'never', now);
        return 'READY';
      case 'NOT_ESTABLISHED':
        if (entry.notEstablishedAt !== null) entry.notEstablishedMs += now - entry.notEstablishedAt;
        entry.notEstablishedAt = now;
        if (entry.notEstablishedMs >= this.frontierWaitCeilingMs) {
          entry.notEstablishedMs = 0;
          await this.recoverFrontier(entry.subject);
        }
        return this.waiting(entry, 'not_established', now);
    }
  }
  /**
   * The NOT_ESTABLISHED wait crossed its ceiling: ask the recovery once for this crossing (a failure is UNAVAILABLE), then
   * keep waiting - the next crossing is one ceiling later. Nothing is acquired and nothing ends.
   */
  private async recoverFrontier(subject: DeliverySubject): Promise<void> {
    // Only the frontier_recovery_* counter: the wait histogram gets exactly one sample per wait, at its end.
    let outcome: FrontierRecoveryOutcome;
    try {
      outcome = await this.frontierRecovery.recover({ userId: subject.userId, sessionId: subject.sessionId, turnId: subject.turnId });
    } catch {
      outcome = 'UNAVAILABLE';
    }
    this.telemetry?.recordPostResponseDispatch('event', `frontier_recovery_${outcome === 'RECOVERY_SCHEDULED' ? 'scheduled' : outcome === 'NOTHING_TO_RECOVER' ? 'nothing' : 'unavailable'}`);
  }
  /**
   * T6-B4: a wait that STARTS is counted by its reason ('wait_started_<reason>', no id, no content), and its end is the
   * readiness-wait histogram (reason, outcome, duration): started minus ended, by reason, is the number of entries waiting
   * now - a person's chain held behind a PENDING frontier (an item parked by a provider outage reads PENDING) is visible
   * while it waits, not only after it.
   */
  private waiting(entry: HeldEntry, reason: WaitReason, now: number): 'WAIT' {
    if (entry.waitReason === null) {
      entry.waitStartedAt = now;
      this.telemetry?.recordPostResponseDispatch('event', `wait_started_${reason}`);
    }
    entry.waitReason = reason;
    this.telemetry?.recordPostResponseDispatch('event','not_ready');
    return 'WAIT';
  }
  /** A wait ended: observable by its last reason and its outcome, never by an id. A delivery that never waited records nothing. */
  private endWait(entry: HeldEntry, outcome: 'ready' | 'never', now: number): void {
    if (entry.waitReason === null) return;
    this.telemetry?.recordPostResponseReadinessWait(entry.waitReason, outcome, now - entry.waitStartedAt);
    entry.waitReason = null;
  }
  /** True when a dispatch ran (whatever its outcome); false when its permit was not granted. */
  private async execute(entry: HeldEntry): Promise<boolean> {
    entry.running = true;
    try {
      const entered: PostResponseBackgroundEntry | null = this.backgroundGate ? await this.backgroundGate.enter(entry.envelope) : PASS;
      if (!entered) { this.telemetry?.recordPostResponseDispatch('event','deferred'); this.notReady(entry); return false; }
      let terminal: boolean;
      try {
        const final = entry.frontierFinal;
        terminal = await withPostResponseAiUsageAttribution(entry.envelope, () => final ? this.dispatcher.dispatch(entry.envelope, { frontierFinal: final }) : this.dispatcher.dispatch(entry.envelope));
      } finally {
        await entered.release().catch(() => undefined);
      }
      if (!terminal) { this.telemetry?.recordPostResponseDispatch('event','retry'); this.retry(entry); return true; }
      this.telemetry?.recordPostResponseDispatch('event','terminal');
      await this.acknowledge(entry);
      return true;
    } catch {
      this.telemetry?.recordPostResponseDispatch('event','failure');
      this.retry(entry);
      return true;
    } finally {
      entry.running = false;
    }
  }
  /** F-7: acknowledged only as owner, and never refreshed after its ACK started (a beat in flight is awaited first). */
  private async acknowledge(entry: HeldEntry): Promise<void> {
    entry.refreshing = false;
    await this.beat;
    let acked: boolean;
    try {
      acked = await this.redis.ack(entry.id);
    } catch {
      // Transport failure: re-delivered in-process later; the ledger answers a terminal execution at once.
      entry.refreshing = true;
      this.retry(entry);
      return;
    }
    this.telemetry?.recordPostResponseDispatch('ack', acked ? 'success' : 'ownership_lost');
    this.drop(entry);
    // Defect 2: only after a successful OWNER ACK of a terminal dispatch, and only a user UUID (opaque, never logged). Best
    // effort: a failed publish leaves the other instances on their readiness backoff.
    if (acked && UUID.test(entry.lane)) void this.redis.publishLaneDone?.(entry.lane)?.catch(() => undefined);
  }
  private notReady(entry: HeldEntry): void {
    if (entry.lost) { this.drop(entry); return; }
    entry.kind = 'NOT_READY';
    entry.dueAt = Date.now() + entry.readinessBackoffMs;
    entry.readinessBackoffMs = Math.min(POST_RESPONSE_READINESS_POLICY.maxBackoffMs, entry.readinessBackoffMs * 2);
  }
  private retry(entry: HeldEntry): void {
    if (entry.lost) { this.drop(entry); return; }
    entry.kind = 'RETRY';
    entry.dueAt = Date.now() + entry.retryBackoffMs;
    entry.retryBackoffMs = Math.min(POST_RESPONSE_RETRY_POLICY.maxBackoffMs, entry.retryBackoffMs * 2);
  }
  /** A local dispatch of this user finished: whatever of the user's entries waits for readiness is re-checked at once. */
  private recheckLane(lane: string): void {
    for (const entry of this.held.values()) {
      if (entry.lane !== lane || entry.running || entry.kind !== 'NOT_READY') continue;
      entry.dueAt = 0;
      entry.readinessBackoffMs = POST_RESPONSE_READINESS_POLICY.firstBackoffMs;
    }
  }
  /**
   * Liveness for a full hold (the Product Owner's decision of 2026-12-05): when the hold is full and EVERY held entry waits
   * (none running or being checked), the NEWEST held entry whose pending predecessor is NOT held by this process - whatever
   * its lane position - is let go: not acknowledged, it stays pending and is reclaimed after the 30 s window. The room it
   * frees lets the reader reach the predecessor it waits for. One per valve cycle; counted (event 'released', no ids).
   * Entries waiting on a PENDING or NOT_ESTABLISHED frontier, or on a predecessor held here, are never let go.
   */
  private releaseOneIfBlocked(): void {
    if (this.held.size < this.capacity || this.busyLanes.size > 0) return;
    const heldTurns = new Set<string>();
    for (const entry of this.held.values()) {
      if (entry.running || entry.kind !== 'NOT_READY') return; // not every held entry waits
      if (entry.subject) heldTurns.add(entry.subject.turnId);
    }
    let candidate: HeldEntry | undefined;
    for (const entry of this.held.values()) {
      if (entry.pendingPredecessorTurnId === null || heldTurns.has(entry.pendingPredecessorTurnId)) continue;
      if (!candidate || byStreamOrder(entry, candidate) > 0) candidate = entry;
    }
    if (!candidate) return;
    this.telemetry?.recordPostResponseDispatch('event','released');
    this.drop(candidate);
  }
  private drop(entry: HeldEntry): void {
    if (!this.held.delete(entry.id)) return;
    if (this.held.size === 0 && this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = undefined; }
    this.openRoom();
    this.wake();
  }
  private waitForRoom(): Promise<void> {
    if (this.stopped || this.held.size < this.capacity) return Promise.resolve();
    return new Promise(resolve => { this.roomWaiter = resolve; });
  }
  private openRoom(): void { const resume = this.roomWaiter; this.roomWaiter = undefined; resume?.(); }
  /** CTKL-01 F-7: the fenced refresh of EVERY held entry, one beat at a time, only while there is something held. */
  private ensureHeartbeat(): void {
    if (this.heartbeatTimer || this.stopped) return;
    this.heartbeatTimer = setInterval(() => this.heartbeat(), POST_RESPONSE_HEARTBEAT_MS);
    this.heartbeatTimer.unref?.();
  }
  private heartbeat(): void {
    if (this.beating) return;
    this.beating = true;
    this.beat = (async () => {
      // Defect 1 (a hold of up to POST_RESPONSE_HOLD_LIMIT): one fenced round trip per beat when the adapter offers it. The
      // ids are taken and sent in the same turn, so nothing whose ACK has started is in the batch (that ACK awaits this beat).
      if (this.redis.touchMany) {
        const due = [...this.held.values()].filter(entry => !entry.lost && entry.refreshing);
        if (due.length === 0) return;
        let owned: readonly boolean[];
        try {
          owned = await this.redis.touchMany(due.map(entry => entry.id));
        } catch {
          return; // next beat
        }
        if (owned.length !== due.length) return; // an unexpected reply proves nothing: next beat
        due.forEach((entry, index) => { if (owned[index] === false) this.ownershipLost(entry); });
        return;
      }
      for (const entry of [...this.held.values()]) {
        if (!this.held.has(entry.id) || entry.lost || !entry.refreshing) continue;
        // false: another consumer legitimately owns it now - stop refreshing it. A transport failure is retried next beat.
        try {
          if (!await this.redis.touch(entry.id)) this.ownershipLost(entry);
        } catch { /* next beat */ }
      }
    })().finally(() => { this.beating = false; });
  }
  private ownershipLost(entry: HeldEntry): void {
    if (!this.held.has(entry.id) || entry.lost) return; // already let go or acknowledged meanwhile
    entry.lost = true;
    this.telemetry?.recordPostResponseDispatch('event','ownership_lost');
    if (!entry.running) this.drop(entry);
  }
  private async stopHeartbeat(): Promise<void> {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = undefined;
    await this.beat;
  }
  private waitForRetry(): Promise<void> { return new Promise(resolve => { this.resumeRetry = resolve; this.retryTimer = setTimeout(() => this.interruptRetry(), this.retryDelayMs); }); }
  private interruptRetry(): void { if (this.retryTimer) clearTimeout(this.retryTimer); this.retryTimer = undefined; const resume = this.resumeRetry; this.resumeRetry = undefined; resume?.(); }
}

const PASS: PostResponseBackgroundEntry = Object.freeze({ release: async () => undefined });

/** Stream ids `<ms>-<seq>` in stream order; anything unparsable sorts by text. */
function byStreamOrder(a: { readonly id: string }, b: { readonly id: string }): number {
  const [am, as] = a.id.split('-').map(Number), [bm, bs] = b.id.split('-').map(Number);
  if ([am, as, bm, bs].every(Number.isFinite)) return am - bm || as - bs;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** The lane key (the subject's user) and, for a ConversationTurnCompleted with valid ids, the readiness subject. */
function parseDelivery(envelope: string): { readonly userId: string | null; readonly subject: DeliverySubject | null } {
  try {
    const event = JSON.parse(envelope) as { event_type?: unknown; subject_user_id?: unknown; subject_session_id?: unknown; subject_turn_id?: unknown };
    const userId = typeof event?.subject_user_id === 'string' && UUID.test(event.subject_user_id) ? event.subject_user_id : null;
    if (userId && event.event_type === 'ConversationTurnCompleted' && typeof event.subject_session_id === 'string' && UUID.test(event.subject_session_id)
      && typeof event.subject_turn_id === 'string' && UUID.test(event.subject_turn_id)) {
      return { userId, subject: { userId, sessionId: event.subject_session_id, turnId: event.subject_turn_id } };
    }
    return { userId, subject: null };
  } catch {
    return { userId: null, subject: null };
  }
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
