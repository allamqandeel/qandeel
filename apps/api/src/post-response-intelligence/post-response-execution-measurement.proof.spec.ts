// CTKL-01 / QAN-BL-INTEL-13 - execution MEASUREMENT of the corrected Analysis Execution Architecture (the Product Owner's
// verification sections A, B and C, and the M2 evaluation). MEASUREMENT PROOF ONLY: it changes no production code.
//
// It drives the REAL PostResponseIntelligenceConsumerService (lanes, readiness before acquire, the four-state frontier,
// the NOT_ESTABLISHED ceiling and its FrontierRecoveryPort call, the valve, the F-7 heartbeat and fenced ACK), the REAL
// PostResponseIntelligenceDispatcherService (every stage, claim, budget, recovery and frontier branch) and the REAL
// DatabasePostResponseBackgroundGate (permit only), on jest's fake clock, over in-memory MODELS of everything below them.
// No network, no provider, no database, no real sleeping. Post-response takes NO session lease (Addendum D, 0222).
//
// LABELS. Every number this spec prints is MODELLED (an output of this deterministic model), never MEASURED on a real run.
// Its inputs:
//   - provider latencies: drawn per turn, uniformly inside the MEASURED synthetic GPT-6 Luna bands of record §17.8 / the §8
//     sweep (understanding 1.6-3.1 s, association 0.7-0.8 s, intent 1.0 s, candidate generation 3.1-6.5 s); an INJECTED
//     tail (3 % of candidate calls at 10.5-14 s) exceeds the 10 s HCG timeout - those calls time out (MODELLED);
//   - live semantic establishment per exchange 4.5-10.6 s + 6 round trips (the MEASURED per-layer latencies, one call per
//     layer, as in the backlog proof); topic changes take the high end (MODELLED);
//   - one database round trip = DB_MS = 50 ms (MODELLED, never measured on the hosted stack); round trips per stage are
//     COUNTED from the production code paths (the backlog proof's inventory);
//   - reply latency (text 1.2-4.0 s) and time to first audio (calls 0.9-2.5 s, the S8B-01 target band, not a measurement)
//     are EXOGENOUS inputs: the model never lets post-response touch them, and a source pin proves nothing on the reply
//     path imports the consumer or the dispatcher;
//   - arrivals: text 12-40 s gaps with a burst of two quick follow-ups 4 s apart every 10th turn; live calls 8-20 s gaps
//     with a burst of two extra exchanges 3 s apart every 8th turn (the backlog proof's natural cadence) (MODELLED);
//   - the call-analysis worker / durable recovery: one serial analysis order per session, a 2 s scan for call-less
//     EXCHANGE items, paid failures retried after 2 s (L5: the third paid failure commits PROVIDER_FREE), PARKED items
//     resumed unpaid after 20-60 s, INTEGRITY twice -> ABANDONED_INTEGRITY (NEVER) (MODELLED, 0190 / 0191 / 0221 semantics).
// Synthetic numbers are NOT production capacity.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PostResponseIntelligenceConsumerService } from './post-response-intelligence-consumer.service';
import { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import { PostResponseProviderBudgetService } from './post-response-provider-budget.service';
import type { FrontierRecoveryOutcome, FrontierRecoveryPort, IntelligenceEffectState, PostResponseFrontierState, PostResponseRedisConsumer, RedisRuntimeEventEntry } from './post-response-intelligence.types';
import { DatabasePostResponseBackgroundGate } from '../live-analysis/post-response-background-gate';
import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS } from '../hypothesis/hypothesis-candidate-generator-provider.config';
import { DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS } from '../hypothesis/hypothesis-intent-extraction-provider.config';
import { HypothesisIntentExtractionProviderError } from '../hypothesis/hypothesis-intent-extraction-provider.types';
import { DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS } from '../hypothesis/hypothesis-evidence-association-provider.config';
import { DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS } from '../personal-understanding/personal-understanding-capture-provider.config';

const XAUTOCLAIM_MIN_IDLE_MS = 30_000;
const RECLAIM_COUNT = 1;
const READ_BLOCK_MS = 1_000;
const PUBLISHER_DELAY_MS = 500;
/** One database round trip (MODELLED). 50 ms unless a scenario sets `dbMs` (the B1 sensitivity). */
const DB_MS_DEFAULT = 50;
let DB_MS = DB_MS_DEFAULT;
const CU_LOW = 1_000 + 1_500 + 1_000 + 1_000;
const CU_HIGH = 1_700 + 5_400 + 2_100 + 1_400;
const SEGMENTATION_MS = 1_000;
const WORKER_RETRY_MS = 2_000;
const WORKER_SCAN_MS = 2_000;
const PERMITS_TOTAL = 16;
const PERMITS_PER_PERSON = 2;
const SAMPLE_MS = 10_000;

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
function seeded(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296; }; }
const between = (random: () => number, low: number, high: number) => Math.round(low + random() * (high - low));
/** The modelled clock starts at a FIXED instant in every test, so a run does not depend on the wall clock it was started at. */
const MODEL_EPOCH_MS = Date.UTC(2026, 11, 1, 0, 0, 0);
let idCounter = 0;
/** Deterministic identities (a valid UUID shape), so the same seed gives the same run. */
const nextId = () => `00000000-0000-4000-8000-${(++idCounter).toString(16).padStart(12, '0')}`;
const sec = (ms: number) => Math.round(ms / 100) / 10;
function mean(values: readonly number[]): number { return values.length === 0 ? 0 : Math.round(values.reduce((a, b) => a + b, 0) / values.length * 100) / 100; }
function pct(values: readonly number[], p: number): number { if (values.length === 0) return 0; const sorted = [...values].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p / 100 * sorted.length) - 1))]; }
/** p50 / p90 / p95 / p99 / max of a sample, in seconds (or raw with `raw`). */
function dist(values: readonly number[], raw = false) {
  const f = raw ? (x: number) => x : sec;
  return { n: values.length, p50: f(pct(values, 50)), p90: f(pct(values, 90)), p95: f(pct(values, 95)), p99: f(pct(values, 99)), max: f(values.length ? Math.max(...values) : 0) };
}
const report = (label: string, value: unknown) => process.stdout.write(`[CTKL-01 AEA measurement] ${label} ${JSON.stringify(value)}\n`);

// ---------------------------------------------------------------------------------------------------------------------
// Workload: per-turn plans (seeded).
// ---------------------------------------------------------------------------------------------------------------------
type Kind = 'TEXT' | 'LIVE';
type TurnClass = 'NORMAL' | 'TOPIC' | 'CORRECTION' | 'ACK';
/** TEXT: in-request establishment OK / transient failure (durable recovery) / crash before establishment / integrity. LIVE: worker item OK / one paid failure / three paid failures (PROVIDER_FREE) / integrity. Either: parked for parkMs once. */
type EstablishmentPlan = 'OK' | 'TRANSIENT' | 'CRASH' | 'NEVER' | 'PAID_FAIL' | 'PAID_FAIL_3';
interface TurnPlan {
  readonly end: number; readonly burst: boolean; readonly cls: TurnClass; readonly est: EstablishmentPlan; readonly parkMs: number;
  readonly cuMs: number; readonly lat: { readonly U: number; readonly A: number; readonly I: number; readonly C: number };
  /** Reply latency (text) or end-of-speech -> exchange close (calls: TTFA + playout); the reply context is read this long before `end`. */
  readonly replyMs: number; readonly ttfaMs: number;
}
interface SessionSpec { readonly label: string; readonly kind: Kind; readonly plans: readonly TurnPlan[] }

function sessionPlan(label: string, kind: Kind, durationMs: number, seed: number, startMs = 0, injected = true): SessionSpec {
  const random = seeded(seed);
  const ends: Array<{ end: number; burst: boolean }> = [];
  let t = startMs + 1_000 + between(random, 0, 4_000); let k = 0;
  while (t < startMs + durationMs) {
    ends.push({ end: t, burst: false }); k++;
    if (kind === 'LIVE' && k % 8 === 0) { for (let b = 0; b < 2 && t + 3_000 < startMs + durationMs; b++) { t += 3_000; ends.push({ end: t, burst: true }); } }
    if (kind === 'TEXT' && k % 10 === 0) { for (let b = 0; b < 2 && t + 4_000 < startMs + durationMs; b++) { t += 4_000; ends.push({ end: t, burst: true }); } }
    t += kind === 'LIVE' ? between(random, 8_000, 20_000) : between(random, 12_000, 40_000);
  }
  const n = ends.length;
  const plans = ends.map(({ end, burst }, index): TurnPlan => {
    const r = random();
    const cls: TurnClass = r < 0.10 ? 'TOPIC' : r < 0.18 ? 'CORRECTION' : r < 0.28 ? 'ACK' : 'NORMAL';
    const candidate = random() < 0.03 ? between(random, 10_500, 14_000) : cls === 'TOPIC' ? between(random, 4_800, 6_500) : between(random, 3_100, 6_500);
    const lat = { U: cls === 'CORRECTION' ? 3_100 : between(random, 1_600, 3_100), A: between(random, 700, 800), I: 1_000, C: candidate };
    const cuMs = cls === 'TOPIC' ? CU_HIGH : between(random, CU_LOW, CU_HIGH);
    const e = random();
    let est: EstablishmentPlan = kind === 'TEXT' ? (e < 0.04 ? 'TRANSIENT' : 'OK') : (e < 0.04 ? 'PAID_FAIL' : 'OK');
    if (injected) {
      if (kind === 'TEXT' && (index === Math.floor(n / 3) || index === n - 1)) est = 'CRASH';
      if (index === Math.floor(2 * n / 3)) est = 'NEVER';
      if (kind === 'LIVE' && index === Math.floor(n / 2)) est = 'PAID_FAIL_3';
    }
    // PARKED (provider outage / budget): live items 3 %; text only an item recovering its OWN failure, half of them.
    const parkMs = (kind === 'LIVE' ? random() < 0.03 : est === 'TRANSIENT' && random() < 0.5) ? between(random, 20_000, 60_000) : 0;
    const ttfaMs = between(random, 900, 2_500);
    const replyMs = kind === 'TEXT' ? between(random, 1_200, 4_000) : ttfaMs + between(random, 3_000, 8_000);
    // Injected paths are made observable without consuming random draws (the rest of the sequence is unchanged): the NEVER turn
    // is not an ACK (an ACK turn reaches NOT_ELIGIBLE before the frontier check - production order), and a text session gets
    // one transient establishment failure that parks 30 s.
    const injectedCls: TurnClass = injected && est === 'NEVER' && cls === 'ACK' ? 'NORMAL' : cls;
    if (injected && kind === 'TEXT' && index === Math.floor(n / 6)) return { end, burst, cls: injectedCls, est: 'TRANSIENT', parkMs: 30_000, cuMs, lat, replyMs, ttfaMs };
    return { end, burst, cls: injectedCls, est, parkMs, cuMs, lat, replyMs, ttfaMs };
  });
  return { label, kind, plans };
}

// ---------------------------------------------------------------------------------------------------------------------
// Instances: STALLED (every step waits) or KILLED (nothing completes again) - as post-response-consecutive-turns.proof.
// ---------------------------------------------------------------------------------------------------------------------
interface InstanceControl { frozenUntil: number; dead: boolean }
const holdFor = (control: InstanceControl) => async (): Promise<void> => {
  if (control.dead) await new Promise<never>(() => undefined);
  while (Date.now() < control.frozenUntil) await sleep(control.frozenUntil - Date.now());
  if (control.dead) await new Promise<never>(() => undefined);
};
function heldBy<T extends object>(target: T, hold: () => Promise<void>): T {
  return new Proxy(target, { get: (object, key) => {
    const value = (object as Record<PropertyKey, unknown>)[key];
    return typeof value === 'function' ? async (...args: unknown[]) => { await hold(); const out = await (value as (...a: unknown[]) => unknown).apply(object, args); await hold(); return out; } : value;
  } });
}

// ---------------------------------------------------------------------------------------------------------------------
// The Redis stream + consumer group with the F-7 fenced touch / ack, the batched fenced touch (touchMany) and the lane-done
// pub/sub channel (every connected instance subscribed; delivery on a later microtask, as a message on another connection).
// ---------------------------------------------------------------------------------------------------------------------
interface StreamRecord { readonly turnId: string; readonly entryId: string; readonly publishedAt: number; ackedAt?: number; deliveries: number; ackedBy?: string }
class FakeStream {
  readonly records: StreamRecord[] = [];
  private readonly byEntry = new Map<string, StreamRecord>();
  private readonly envelopes = new Map<string, string>();
  private next = 0;
  private readonly pel = new Map<string, { owner: string; deliveredAt: number }>();
  private readonly waiters = new Set<() => void>();
  readonly stats = { reclaims: 0, reclaimedWhileInFlight: 0, ackRefused: 0, touchRefused: 0, doubleAcks: 0, laneDonePublished: 0 };
  private readonly laneSubscribers = new Set<(userId: string) => void>();
  private acked = 0;
  /** B1 instrumentation: the last instant an owner showed it still held the entry (delivery, fenced touch). */
  private readonly lastHeld = new Map<string, number>();
  constructor(private readonly inFlight: (turnId: string) => boolean, private readonly onUnheld: (turnId: string, start: number, end: number, kind: 'unread' | 'released') => void = () => undefined) {}
  publish(turnId: string, envelope: string): void {
    const entryId = `${this.records.length + 1}-0`;
    const record: StreamRecord = { turnId, entryId, publishedAt: Date.now(), deliveries: 0 };
    this.records.push(record); this.byEntry.set(entryId, record); this.envelopes.set(entryId, envelope);
    // Redis serves blocked XREADGROUP clients in the order they blocked (FIFO): the longest-blocked reader gets the new entry
    // and the others STAY blocked. (Waking every reader let the first in line win every entry and re-block first, so one
    // instance read almost everything once the hold no longer filled - a model artifact, not Redis behaviour.)
    const longestBlocked = this.waiters.values().next().value;
    longestBlocked?.();
  }
  outstanding(): number { return this.records.length - this.acked; }
  /** The lane-done channel from outside a consumer (the B1 frontier-wake switch): every connected instance hears it. */
  announce(userId: string): void { this.stats.laneDonePublished++; for (const subscriber of [...this.laneSubscribers]) void Promise.resolve().then(() => subscriber(userId)); }
  pendingAtEnd(): number { return this.pel.size + (this.records.length - this.next); }
  consumer(name: string, control: InstanceControl): PostResponseRedisConsumer {
    const hold = holdFor(control);
    let open = false;
    const closers = new Set<() => void>();
    let laneHandler: ((userId: string) => void) | undefined;
    const deliver = (userId: string) => { if (open) laneHandler?.(userId); };
    const owns = (entryId: string): boolean => {
      const entry = this.pel.get(entryId);
      if (entry?.owner !== name) { this.stats.touchRefused++; return false; }
      entry.deliveredAt = Date.now(); this.lastHeld.set(entryId, Date.now()); return true;
    };
    const take = (count: number): RedisRuntimeEventEntry[] => {
      const batch: RedisRuntimeEventEntry[] = [];
      while (this.next < this.records.length && batch.length < count) {
        const record = this.records[this.next++];
        if (Date.now() > record.publishedAt) this.onUnheld(record.turnId, record.publishedAt, Date.now(), 'unread');
        this.lastHeld.set(record.entryId, Date.now());
        this.pel.set(record.entryId, { owner: name, deliveredAt: Date.now() }); record.deliveries++;
        batch.push({ id: record.entryId, envelope: this.envelopes.get(record.entryId)! });
      }
      return batch;
    };
    return {
      enabled: true,
      connect: async () => { await hold(); open = true; this.laneSubscribers.add(deliver); },
      read: async (count = 10) => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const ready = take(count); if (ready.length > 0) return ready;
        await new Promise<void>((resolve, reject) => {
          const done = () => { clearTimeout(timer); this.waiters.delete(done); closers.delete(close); resolve(); };
          const close = () => { clearTimeout(timer); this.waiters.delete(done); closers.delete(close); reject(new Error('connection closed')); };
          const timer = setTimeout(done, READ_BLOCK_MS);
          this.waiters.add(done); closers.add(close);
        });
        await hold();
        return take(count);
      },
      reclaim: async () => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const claimed: RedisRuntimeEventEntry[] = [];
        for (const [entryId, entry] of [...this.pel.entries()].sort((a, b) => Number.parseInt(a[0], 10) - Number.parseInt(b[0], 10))) {
          if (claimed.length >= RECLAIM_COUNT) break;
          if (Date.now() - entry.deliveredAt < XAUTOCLAIM_MIN_IDLE_MS) continue;
          const record = this.byEntry.get(entryId)!;
          this.stats.reclaims++;
          if (this.inFlight(record.turnId)) this.stats.reclaimedWhileInFlight++;
          this.onUnheld(record.turnId, this.lastHeld.get(entryId) ?? entry.deliveredAt, Date.now(), 'released');
          this.lastHeld.set(entryId, Date.now());
          this.pel.set(entryId, { owner: name, deliveredAt: Date.now() }); record.deliveries++;
          claimed.push({ id: entryId, envelope: this.envelopes.get(entryId)! });
        }
        return claimed;
      },
      touch: async (entryId: string) => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        return owns(entryId);
      },
      touchMany: async (entryIds: readonly string[]) => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        return entryIds.map(owns);
      },
      publishLaneDone: async (userId: string) => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        this.stats.laneDonePublished++;
        for (const subscriber of [...this.laneSubscribers]) void Promise.resolve().then(() => subscriber(userId));
      },
      setLaneDoneHandler: (handler: ((userId: string) => void) | undefined) => { laneHandler = handler; },
      ack: async (entryId: string) => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const entry = this.pel.get(entryId);
        if (entry?.owner !== name) { this.stats.ackRefused++; return false; }
        this.pel.delete(entryId);
        const record = this.byEntry.get(entryId)!;
        if (record.ackedAt === undefined) { record.ackedAt = Date.now(); record.ackedBy = name; this.acked++; } else this.stats.doubleAcks++;
        return true;
      },
      close: async () => { await hold(); open = false; this.laneSubscribers.delete(deliver); for (const close of [...closers]) close(); },
    };
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Per-turn state of the world (one PostgreSQL), shared by every instance.
// ---------------------------------------------------------------------------------------------------------------------
type EstState = 'REQUEST' | 'QUEUED' | 'PARKED' | 'WORKER' | 'CRASHED' | 'DONE' | 'ABANDONED';
interface Turn {
  readonly id: string; readonly userId: string; readonly sessionId: string; readonly kind: Kind; readonly label: string;
  readonly index: number; readonly plan: TurnPlan; readonly finalizedAt: number;
  publishedAt?: number; est: EstState; durable: boolean; establishedAt?: number; providerFree: boolean;
  firstReadinessAt?: number; lastAnswer?: { reason: 'predecessor' | 'pending' | 'not_established' | 'ready'; at: number };
  wait: { predecessor: number; pending: number; not_established: number };
  dispatches: Array<{ start: number; end?: number; instance: number }>; acquiredAt?: number;
  providerCalls: Map<string, number>; writes: Map<string, number>; lastProviderEndAt?: number;
  state?: string; finishedAt?: number; attempts: number;
  /** M2 model: association-branch time this execution did not spend on the wall clock (it overlapped the intent branch). */
  m2Branch: { startedAt?: number; hiddenMs: number; joined: boolean; firstGapSyncSeen: boolean; updateBatchRan: boolean };
  /** B1 instrumentation: the establishment's timeline (what the frontier waited on), the instant the frontier became final
   * (ESTABLISHED or NEVER), the stream entry's unheld intervals (not owned by any live hold: unread, or let go until a
   * reclaim), the permit waits of its dispatches, and the provider time it spent. MODELLED; no production effect. */
  estLog: Array<{ kind: EstSegment; start: number; end: number }>; frontierFinalAt?: number; abandonedAt?: number;
  unheld: Array<{ start: number; end: number; kind: 'unread' | 'released' }>; gateWaits: Array<{ start: number; end: number }>; providerMs: number;
}
type EstSegment = 'order' | 'scan' | 'park' | 'compute' | 'retry' | 'recovery';
interface Execution { id: string; turn: Turn; state: 'RUNNING' | 'COMPLETED' | 'SKIPPED' | 'QUARANTINED' | 'FAILED'; attempt_count: number; outcome?: string; stage?: string; effects: Map<string, IntelligenceEffectState> }

type CommitRule = 'EXACT_INPUTS' | 'SAME_SP_SEQUENCE';
type M2Mode = 'NONE' | 'BRAIN' | 'BRANCHES' | 'BOTH';
interface Fault { readonly atMs: number; readonly instance: number; readonly kind: 'stall' | 'die'; readonly forMs?: number }
interface Scenario {
  readonly label: string; readonly sessions: readonly SessionSpec[]; readonly instances: number; readonly drainMs: number;
  readonly commitRule?: CommitRule; readonly m2?: M2Mode; readonly faults?: readonly Fault[];
  /** NEGATIVE CONTROL only: the readiness model answers no pending predecessor (the 0220 rule removed). */
  readonly noPredecessorRule?: boolean;
  readonly concurrency?: number;
  /** B1 / B2 switches (configuration of the PRODUCTION consumer, or of the model): hold limits, a database round trip, and a
   * frontier wake (the establishment announcing the person's id on the lane-done channel when its frontier becomes final).
   * frontierWake: 'WORKER' (the default, SHIPPED by the T6-B follow-up 2: CallAnalysisWorker.frontierSettled -> the worker
   * host's publishLaneDone when a worker-owned item settles COMPLETE / ABANDONED_INTEGRITY), false (before: the readiness
   * backoff only), true (every establishment announces, the written request path included - not shipped). */
  readonly holdLimit?: number; readonly userHoldLimit?: number; readonly dbMs?: number; readonly frontierWake?: boolean | 'WORKER';
  /** B4 switch (the call-analysis queue's PARKED retry, a database policy - modelled): see `parkedWaitMs`. Default
   * BACKOFF_EVIDENCE (OC-B, QAN-BL-INTEL-14: the backoff plus the recovery signal on every provider answer). */
  readonly parkPolicy?: ParkPolicy;
}

/**
 * T6-B4: how long a PARKED item waits for an outage of `outageMs` (MODELLED from 0191 / 0221's settle: a failed attempt is
 * retried after 2 s then 4 s; the third failure parks it).
 *  - AT_RECOVERY: it resumes when the provider recovers (the model before B4 - an ideal no shipped policy achieved).
 *  - FIXED_300:   0221 as shipped - parked at the third failure (~6 s) and asked again 300 s later, whatever the outage.
 *  - BACKOFF:     0225 - an unpaid PARKED retry continues the same doubling (2 s x 2^(attempt-1)) capped at the 300 s
 *                 policy value, so it resumes at the first probe after the outage (no new number).
 *  - BACKOFF_WAKE: 0225 R3 (SHIPPED) - BACKOFF, and a parked item is woken once in its life by the recovery signal: the first
 *                 worker PROVIDER commit (of any session) after its outage ended, at most one signal per worker scan
 *                 interval (CallAnalysisWorker.signalRecovery -> server_wake_recovered_call_analysis_v1). The wait below is
 *                 its upper bound (no signal); a single-person run has no other session to signal it.
 *  - BACKOFF_EVIDENCE: TASK 6 OC-B (QAN-BL-INTEL-14, SHIPPED) - the same signal and the same once-per-item wake, sent on the
 *                 event that actually unblocks a parked provider-path item: ANY answer of the selected brain provider in the
 *                 instance (the worker's own establishments, the written request's establishment and every post-response
 *                 provider stage - the person's own frontier work included), through the accounting boundary's settlement
 *                 (CallAnalysisWorker.providerAnswered). Modelled under the R3 convention: the outage is the provider's, so an
 *                 answer before the item's outage ended is not evidence (a same-provider call would have failed); the
 *                 model counts the post-response and establishment calls it models and each turn's reply (the selected provider
 *                 generates it: replyRouterFor), at the latest instant the reply's settlement can have happened (its close).
 */
export type ParkPolicy = 'AT_RECOVERY' | 'FIXED_300' | 'BACKOFF' | 'BACKOFF_WAKE' | 'BACKOFF_EVIDENCE';
export function parkedWaitMs(policy: ParkPolicy, outageMs: number): number {
  if (policy === 'AT_RECOVERY' || outageMs <= 0) return outageMs;
  let t = 0;
  for (let attempt = 1; ; attempt += 1) {
    if (t >= outageMs) return t;
    const wait = attempt < 3 ? 2_000 * 2 ** (attempt - 1) : policy === 'FIXED_300' ? 300_000 : Math.min(300_000, 2_000 * 2 ** (attempt - 1)); // BACKOFF, BACKOFF_WAKE and BACKOFF_EVIDENCE alike
    t += wait;
  }
}

/**
 * The live semantic establishment: one serial analysis order per session (0210 / 0191), the call-analysis worker for call
 * exchanges and for call-less EXCHANGE recovery items (0221), and the Session Semantic Clock its commits revalidate.
 */
class Establishment {
  readonly stats = { clockWrites: 0, staleFromPostResponse: 0, genuineStale: 0, paidReEvaluations: 0, providerFailures: 0, providerFreeUnits: 0, commits: 0, transientFailures: 0, parks: 0, recoveryWakes: 0, recoverySignals: 0, abandoned: 0, adoptedByNextMessage: 0, ceilingRecoveries: 0, ceilingRecoveryAsks: 0 };
  private readonly clocks = new Map<string, { sp: number; seq: number }>();
  private readonly queues = new Map<string, { jobs: Array<() => Promise<void>>; draining: boolean }>();
  stopped = false;
  /** B1 model switch: called when a turn's frontier becomes final (ESTABLISHED or NEVER). */
  onFrontierFinal: (turn: Turn) => void = () => undefined;
  /** The shipped frontier wake: only a worker-owned item (call half or durable EXCHANGE) announces when it settles. */
  onWorkerFrontierFinal: (turn: Turn) => void = () => undefined;
  parkPolicy: ParkPolicy = 'AT_RECOVERY';
  /** BACKOFF_WAKE / BACKOFF_EVIDENCE: the parked items waiting (each woken at most once) and the last signal (one per scan interval). */
  private readonly parked = new Set<{ readonly readyAt: number; readonly wake: () => void }>();
  private lastRecoverySignalAt = -Infinity;
  constructor(private readonly rule: CommitRule) {}
  /** 0225 R3: a worker PROVIDER commit is the recovery signal; it wakes every parked item whose outage has ended. */
  /** OC-B (BACKOFF_EVIDENCE): a modelled provider call outside the worker answered (a post-response stage, the written request's establishment). */
  providerAnswered(): void { if (this.parkPolicy === 'BACKOFF_EVIDENCE') this.signalRecovery(); }
  private signalRecovery(): void {
    if ((this.parkPolicy !== 'BACKOFF_WAKE' && this.parkPolicy !== 'BACKOFF_EVIDENCE') || this.parked.size === 0) return;
    const now = Date.now();
    if (now - this.lastRecoverySignalAt < WORKER_SCAN_MS) return;
    this.lastRecoverySignalAt = now;
    this.stats.recoverySignals++;
    for (const waiter of [...this.parked]) if (now >= waiter.readyAt) { this.stats.recoveryWakes++; waiter.wake(); }
  }
  private park(outageMs: number): Promise<void> {
    const bound = parkedWaitMs(this.parkPolicy, outageMs);
    if (this.parkPolicy !== 'BACKOFF_WAKE' && this.parkPolicy !== 'BACKOFF_EVIDENCE') return sleep(bound);
    return new Promise<void>((resolve) => {
      const waiter = { readyAt: Date.now() + outageMs, wake: () => { clearTimeout(timer); this.parked.delete(waiter); resolve(); } };
      const timer = setTimeout(waiter.wake, bound);
      this.parked.add(waiter);
    });
  }
  private log(turn: Turn | undefined, kind: EstSegment, start: number): void { if (turn && Date.now() > start) turn.estLog.push({ kind, start, end: Date.now() }); }
  private clock(session: string) { let c = this.clocks.get(session); if (!c) { c = { sp: 0, seq: 0 }; this.clocks.set(session, c); } return c; }
  /** One clock-advancing post-response write: the Same-SP sequence only (0072); it never moves current_sp or identity. */
  advanceSameSp(session: string): void { this.clock(session).seq++; this.stats.clockWrites++; }
  frontier(turn: Turn): PostResponseFrontierState {
    if (turn.est === 'DONE') return 'ESTABLISHED';
    if (turn.est === 'ABANDONED') return 'NEVER';
    return turn.durable ? 'PENDING' : 'NOT_ESTABLISHED';
  }
  private enqueue(session: string, job: () => Promise<void>): void {
    const queue = this.queues.get(session) ?? { jobs: [], draining: false };
    this.queues.set(session, queue);
    queue.jobs.push(job);
    if (queue.draining) return;
    queue.draining = true;
    void (async () => { try { while (queue.jobs.length > 0 && !this.stopped) await queue.jobs.shift()!(); } finally { queue.draining = false; } })();
  }
  /** Token read -> computation -> commit under the rule in force, R16's one re-evaluation, L5's three paid attempts. */
  private async compute(session: string, cuMs: number, forcedPaidFailures: number, turn?: Turn): Promise<{ providerFree: boolean }> {
    for (let attempt = 1; ; attempt++) {
      let token = { ...this.clock(session) };
      let computeMs = cuMs + 6 * DB_MS;
      let retriesLeft = 1;
      let failed = attempt <= forcedPaidFailures;
      for (;;) {
        const computeStart = Date.now();
        await sleep(computeMs);
        this.log(turn, 'compute', computeStart);
        if (failed) break;
        const now = this.clock(session);
        const sequenceMoved = now.seq !== token.seq;
        if (!(this.rule === 'SAME_SP_SEQUENCE' && sequenceMoved)) { now.sp++; now.seq = 0; this.stats.commits++; return { providerFree: false }; }
        this.stats.staleFromPostResponse++;
        if (retriesLeft === 0) { failed = true; break; }
        retriesLeft--; this.stats.paidReEvaluations++;
        token = { ...this.clock(session) };
        computeMs = Math.max(0, cuMs - SEGMENTATION_MS) + 2 * DB_MS;
      }
      this.stats.providerFailures++;
      if (attempt >= 3) { const now = this.clock(session); now.sp++; now.seq = 0; this.stats.providerFreeUnits++; this.stats.commits++; return { providerFree: true }; }
      this.stats.paidReEvaluations++;
      const retryStart = Date.now();
      await sleep(WORKER_RETRY_MS);
      this.log(turn, 'retry', retryStart);
    }
  }
  /** A durable (worker-owned) item: scan delay for call-less items, an optional park, then the establishment. */
  private workerJob(turn: Turn, callLess: boolean): () => Promise<void> {
    const enqueuedAt = Date.now();
    return async () => {
      if (this.stopped) return;
      this.log(turn, 'order', enqueuedAt);
      const scanStart = Date.now();
      if (callLess) await sleep(WORKER_SCAN_MS - (Date.now() % WORKER_SCAN_MS));
      this.log(turn, 'scan', scanStart);
      const parkStart = Date.now();
      if (turn.plan.parkMs > 0) { turn.est = 'PARKED'; this.stats.parks++; await this.park(turn.plan.parkMs); }
      this.log(turn, 'park', parkStart);
      turn.est = 'WORKER';
      if (turn.plan.est === 'NEVER') {
        // INTEGRITY confirmed twice -> ABANDONED_INTEGRITY (0191 B3): the head skips it from now on.
        const computeStart = Date.now();
        await sleep(turn.plan.cuMs + 6 * DB_MS);
        this.log(turn, 'compute', computeStart);
        turn.est = 'ABANDONED'; turn.abandonedAt = Date.now(); turn.frontierFinalAt = turn.abandonedAt; this.stats.abandoned++; this.onFrontierFinal(turn); this.onWorkerFrontierFinal(turn); return;
      }
      const forced = turn.plan.est === 'PAID_FAIL' && turn.kind === 'LIVE' ? 1 : turn.plan.est === 'PAID_FAIL_3' ? 3 : 0;
      const { providerFree } = await this.compute(turn.sessionId, turn.plan.cuMs, forced, turn);
      turn.providerFree = providerFree; turn.est = 'DONE'; turn.establishedAt = Date.now(); turn.frontierFinalAt = turn.establishedAt; this.onFrontierFinal(turn); this.onWorkerFrontierFinal(turn);
      if (!providerFree) this.signalRecovery();
    };
  }
  /** Turn finalization (the CTC outbox row committed). */
  finalized(turn: Turn, sessionTurns: readonly Turn[]): void {
    if (turn.kind === 'LIVE') { turn.durable = true; turn.est = 'QUEUED'; this.enqueue(turn.sessionId, this.workerJob(turn, false)); return; }
    if (turn.plan.est === 'CRASH') { turn.est = 'CRASHED'; return; } // the request died after the outbox commit, before establishing
    // B-2: an earlier crashed exchange is adopted by this request's failure handler (head of order), oldest first.
    const crashed = sessionTurns.filter(other => other.index < turn.index && other.est === 'CRASHED');
    const blocked = crashed.length > 0 || sessionTurns.some(other => other.index < turn.index && other.durable && other.est !== 'DONE' && other.est !== 'ABANDONED');
    for (const other of crashed) { this.log(other, 'recovery', other.finalizedAt); other.durable = true; other.est = 'QUEUED'; this.stats.adoptedByNextMessage++; this.enqueue(turn.sessionId, this.workerJob(other, true)); }
    if (blocked) { turn.durable = true; turn.est = 'QUEUED'; this.enqueue(turn.sessionId, this.workerJob(turn, true)); return; }
    turn.est = 'REQUEST';
    const requestAt = Date.now();
    this.enqueue(turn.sessionId, async () => {
      if (this.stopped) return;
      this.log(turn, 'order', requestAt);
      if (turn.plan.est === 'TRANSIENT' || turn.plan.est === 'NEVER') {
        const failedStart = Date.now();
        await sleep(turn.plan.cuMs + 6 * DB_MS); // the in-request attempt fails (typed, paid)
        this.log(turn, 'compute', failedStart);
        this.stats.transientFailures++;
        turn.durable = true; turn.est = 'QUEUED'; // the failure handler enqueues durably (0221)
        this.enqueue(turn.sessionId, this.workerJob(turn, true));
        return;
      }
      const { providerFree } = await this.compute(turn.sessionId, turn.plan.cuMs, 0, turn);
      turn.providerFree = providerFree; turn.est = 'DONE'; turn.establishedAt = Date.now(); turn.frontierFinalAt = turn.establishedAt; this.onFrontierFinal(turn);
      if (!providerFree) this.providerAnswered();
    });
  }
  /** FrontierRecoveryPort at the ceiling: server_enqueue_text_exchange_recovery_v1. */
  recover(turn: Turn): FrontierRecoveryOutcome {
    this.stats.ceilingRecoveryAsks++;
    if (turn.est === 'DONE') return 'NOTHING_TO_RECOVER';
    if (turn.est === 'REQUEST') return 'UNAVAILABLE'; // IN_PROGRESS: a live work lease exists
    if (turn.durable) return 'RECOVERY_SCHEDULED'; // ALREADY_QUEUED
    if (turn.est === 'CRASHED') this.log(turn, 'recovery', turn.finalizedAt);
    turn.durable = true; turn.est = 'QUEUED'; this.stats.ceilingRecoveries++;
    this.enqueue(turn.sessionId, this.workerJob(turn, true));
    return 'RECOVERY_SCHEDULED';
  }
}

/** The shared background permits (16 in total, 2 per person; 5 s wait), one database for every instance. */
function sharedPermits(stats: { permitWaits: number }): BackgroundPermitGate {
  let total = 0; const perUser = new Map<string, number>();
  return {
    acquire: async (userId: string) => {
      const started = Date.now();
      for (;;) {
        await sleep(DB_MS);
        if (total < PERMITS_TOTAL && (perUser.get(userId) ?? 0) < PERMITS_PER_PERSON) {
          total++; perUser.set(userId, (perUser.get(userId) ?? 0) + 1);
          let released = false;
          return { waitedMs: Date.now() - started, release: async () => { await sleep(DB_MS); if (released) return; released = true; total--; perUser.set(userId, perUser.get(userId)! - 1); } };
        }
        stats.permitWaits++;
        if (Date.now() - started >= 5_000) return null;
        await sleep(250);
      }
    },
  } as BackgroundPermitGate;
}

// ---------------------------------------------------------------------------------------------------------------------
// The simulation.
// ---------------------------------------------------------------------------------------------------------------------
interface SimResult {
  readonly label: string; readonly turns: Turn[]; readonly series: Array<{ at: number; outstanding: number }>;
  readonly lastFinalizedAt: number; readonly establishment: Establishment['stats']; readonly stream: FakeStream['stats'];
  readonly pendingAtEnd: number; readonly unacked: number; readonly overlappingDispatches: number;
  readonly maxConcurrentPerUser: number; readonly telemetry: Record<string, number>; readonly permitWaits: number;
  readonly readinessWaitSamples: Array<{ reason: string; outcome: string; ms: number }>; readonly startedAt: number;
  /** Dispatches in flight on a faulted instance at the moment of its fault (the most it can strand). */
  readonly inFlightAtFaults: number;
  readonly instanceLoad: ReadonlyArray<ReadonlyArray<{ at: number; running: number }>>; readonly concurrency: number;
}

async function simulate(scenario: Scenario): Promise<SimResult> {
  // Every simulation starts on the same clock phase (a whole minute after MODEL_EPOCH_MS), whatever ran before it in the test:
  // the worker scan and the readiness backoff are phase-sensitive, so the numbers then do not depend on a test's position.
  const phase = (Date.now() - MODEL_EPOCH_MS) % 60_000;
  if (phase !== 0) await jest.advanceTimersByTimeAsync(60_000 - phase);
  idCounter = 0;
  const startedAt = Date.now();
  const m2 = scenario.m2 ?? 'NONE';
  DB_MS = scenario.dbMs ?? DB_MS_DEFAULT;
  const est = new Establishment(scenario.commitRule ?? 'EXACT_INPUTS');
  est.parkPolicy = scenario.parkPolicy ?? 'BACKOFF_EVIDENCE';
  const turns: Turn[] = [];
  const byId = new Map<string, Turn>();
  const executions = new Map<string, Execution>();
  const byExecutionId = new Map<string, Execution>();
  const finalizedByUser = new Map<string, Turn[]>();
  const firstOpen = new Map<string, number>();
  const inFlight = new Map<string, number>();
  const stream = new FakeStream(turnId => (inFlight.get(turnId) ?? 0) > 0, (turnId, start, end, kind) => byId.get(turnId)?.unheld.push({ start, end, kind }));
  /** B1 instrumentation: each instance's running dispatches over time (capacity = POST_RESPONSE_CONCURRENCY dispatches). */
  const instanceLoad: Array<Array<{ at: number; running: number }>> = Array.from({ length: scenario.instances }, () => [{ at: Date.now(), running: 0 }]);
  const instanceRunning: number[] = Array.from({ length: scenario.instances }, () => 0);
  const loadChange = (n: number, delta: number) => { instanceRunning[n] += delta; instanceLoad[n].push({ at: Date.now(), running: instanceRunning[n] }); };
  const telemetryCounts: Record<string, number> = {};
  const readinessWaitSamples: Array<{ reason: string; outcome: string; ms: number }> = [];
  const permitStats = { permitWaits: 0 };
  const permits = sharedPermits(permitStats);
  let overlappingDispatches = 0, maxConcurrentPerUser = 0;
  const runningPerUser = new Map<string, number>();
  const ledgerCostMs = (turn: Turn | undefined, method: string): number => {
    if (!turn) return DB_MS;
    if ((m2 === 'BRAIN' || m2 === 'BOTH') && method === 'completeHimBrainContextMaterialization') return 0;
    if ((m2 === 'BRANCHES' || m2 === 'BOTH') && turn.m2Branch.startedAt !== undefined && !turn.m2Branch.joined) {
      const branch = (method === 'claim:ASSOCIATION_PROVIDER' || method === 'completeAssociation' || method === 'executeHypothesisUpdateBatch' || (method === 'syncInformationGaps' && turn.m2Branch.updateBatchRan && !turn.m2Branch.firstGapSyncSeen));
      if (branch) { turn.m2Branch.hiddenMs += DB_MS; return 0; }
    }
    return DB_MS;
  };
  /** M2 join: the intent branch waits for whatever of the association branch had not finished yet. */
  const m2Join = async (turn: Turn): Promise<void> => {
    if (!(m2 === 'BRANCHES' || m2 === 'BOTH') || turn.m2Branch.startedAt === undefined || turn.m2Branch.joined) return;
    turn.m2Branch.joined = true;
    const elapsed = Date.now() - turn.m2Branch.startedAt;
    if (turn.m2Branch.hiddenMs > elapsed) await sleep(turn.m2Branch.hiddenMs - elapsed);
  };
  const clockWrite = (turn: Turn) => est.advanceSameSp(turn.sessionId);
  const wrote = (turn: Turn, name: string) => turn.writes.set(name, (turn.writes.get(name) ?? 0) + 1);

  // The 0022 ledger and the typed completions (one database for every instance).
  const rpc = async <T>(turn: Turn | undefined, method: string, work: () => T): Promise<T> => { const cost = ledgerCostMs(turn, method); if (cost > 0) await sleep(cost); return work(); };
  const running = (id: string) => { const execution = byExecutionId.get(id); return execution?.state === 'RUNNING' ? execution : undefined; };
  const complete = (id: string, key: string, code: string, payload: unknown = null, reference: string | null = null): boolean => {
    const execution = running(id); const effect = execution?.effects.get(key);
    if (!execution || effect?.state !== 'CLAIMED') return false;
    execution.effects.set(key, { effect_key: key, state: 'COMPLETED', result_code: code, result_reference: reference, result_payload: payload } as never);
    return true;
  };
  const insertCompleted = (id: string, key: string, code: string): boolean => {
    const execution = running(id); if (!execution || execution.effects.has(key)) return false;
    execution.effects.set(key, { effect_key: key, state: 'COMPLETED', result_code: code, result_reference: null, result_payload: null } as never);
    return true;
  };
  const turnOfExecution = (id: string) => byExecutionId.get(id)?.turn;
  const repository = {
    acquire: async (input: { id: string; eventId: string; userId: string; sessionId: string; sourceTurnId: string; processingPath: 'FAST' | 'DEEP' | null; safetyDisposition: string | null }) => rpc(byId.get(input.sourceTurnId), 'acquire', () => {
      const turn = byId.get(input.sourceTurnId)!;
      let execution = executions.get(input.sourceTurnId);
      if (!execution) { execution = { id: input.id, turn, state: 'RUNNING', attempt_count: 1, effects: new Map() }; executions.set(input.sourceTurnId, execution); byExecutionId.set(input.id, execution); turn.acquiredAt = Date.now(); }
      else if (execution.state === 'RUNNING' && execution.id !== input.id) execution.attempt_count = Math.min(execution.attempt_count + 1, 5);
      turn.attempts = execution.attempt_count;
      return { id: execution.id, event_id: input.eventId, user_id: input.userId, session_id: input.sessionId, source_turn_id: input.sourceTurnId, event_version: '2.0', processing_path: input.processingPath, safety_disposition: input.safetyDisposition, state: execution.state, attempt_count: execution.attempt_count };
    }),
    effects: (id: string) => rpc(turnOfExecution(id), 'effects', () => [...(byExecutionId.get(id)?.effects.values() ?? [])].sort((a, b) => a.effect_key.localeCompare(b.effect_key))),
    claim: (id: string, key: string) => rpc(turnOfExecution(id), `claim:${key}`, () => {
      const execution = running(id); if (!execution || execution.effects.has(key)) return false;
      execution.effects.set(key, { effect_key: key, state: 'CLAIMED', result_code: null, result_reference: null, result_payload: null } as never); return true;
    }),
    completeMemory: (id: string, result: { decision: string; evidenceId?: string }) => rpc(turnOfExecution(id), 'completeMemory', () => result.decision === 'SKIP' ? complete(id, 'MEMORY_WRITE', 'NO_FRESH_EVIDENCE') : complete(id, 'MEMORY_WRITE', 'FRESH_EVIDENCE_CREATED', null, result.evidenceId ?? null)),
    completeUnderstandingCapture: (id: string) => rpc(turnOfExecution(id), 'completeUnderstandingCapture', () => { const turn = turnOfExecution(id)!; const ok = complete(id, 'UNDERSTANDING_CAPTURE_PROVIDER', 'NO_UNDERSTANDING_RECORDED'); if (ok) { clockWrite(turn); wrote(turn, 'capture_v4'); } return ok ? 'COMPLETED' : 'NO_OP'; }),
    completeAssociation: (id: string, result: { code: string; commands?: unknown }) => rpc(turnOfExecution(id), 'completeAssociation', () => complete(id, 'ASSOCIATION_PROVIDER', result.code, result.code === 'AUTHORIZED_COMMANDS' ? result.commands : null)),
    completeIntent: (id: string, result: { status: string; intent?: unknown }) => rpc(turnOfExecution(id), 'completeIntent', () => complete(id, 'INTENT_PROVIDER', result.status === 'AUTHORIZED' ? 'INTENT_AUTHORIZED' : 'INTENT_NOT_AUTHORIZED', result.intent ?? null)),
    buildSubjectGroundingUniverse: (id: string) => rpc(turnOfExecution(id), 'buildSubjectGroundingUniverse', () => turnOfExecution(id)!.est === 'DONE'
      ? { status: 'ESTABLISHED', universe: { executionId: id, frontierSp: null, entries: [] } }
      : { status: 'SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED' }),
    completeCandidateProvider: (id: string, plan: { code: string }) => rpc(turnOfExecution(id), 'completeCandidateProvider', () => complete(id, 'CANDIDATE_PROVIDER', plan.code)),
    persistHypothesisGeneration: (id: string) => rpc(turnOfExecution(id), 'persistHypothesisGeneration', () => { const turn = turnOfExecution(id)!; const ok = complete(id, 'HYPOTHESIS_PERSISTENCE', 'HYPOTHESES_PERSISTED', []); if (ok) { clockWrite(turn); wrote(turn, 'persistence'); } return ok; }),
    executeHypothesisUpdateBatch: (id: string) => rpc(turnOfExecution(id), 'executeHypothesisUpdateBatch', () => { const turn = turnOfExecution(id)!; const ok = insertCompleted(id, 'HYPOTHESIS_UPDATE_BATCH', 'UPDATES_APPLIED'); if (ok) { clockWrite(turn); wrote(turn, 'update_batch'); turn.m2Branch.updateBatchRan = true; } return ok; }),
    executeConfidenceBatch: (id: string) => rpc(turnOfExecution(id), 'executeConfidenceBatch', () => { const turn = turnOfExecution(id)!; const ok = insertCompleted(id, 'CONFIDENCE_BATCH', 'NO_CONFIDENCE_TARGETS'); if (ok) { clockWrite(turn); wrote(turn, 'confidence_batch'); } return ok ? 'COMPLETED' : 'NO_OP'; }),
    completeHimBrainContextMaterialization: (id: string) => rpc(turnOfExecution(id), 'completeHimBrainContextMaterialization', () => { const ok = insertCompleted(id, 'HIM_BRAIN_CONTEXT_MATERIALIZATION', 'NO_HIM_BRAIN_CONTEXT'); if (ok) wrote(turnOfExecution(id)!, 'brain_context'); return ok ? 'COMPLETED' : 'NO_OP'; }),
    syncInformationGaps: (id: string) => rpc(turnOfExecution(id), 'syncInformationGaps', () => { const turn = turnOfExecution(id)!; if (running(id)) { clockWrite(turn); wrote(turn, turn.m2Branch.updateBatchRan && !turn.m2Branch.firstGapSyncSeen ? 'gap_sync_after_update' : 'gap_sync_final'); } if (turn.m2Branch.updateBatchRan) turn.m2Branch.firstGapSyncSeen = true; return { status: 'NO_INFORMATION_GAPS', gaps: [] }; }),
    finish: async (id: string, state: Execution['state'], outcome: string, stage: string) => {
      const turn = turnOfExecution(id); if (turn) await m2Join(turn);
      return rpc(turn, 'finish', () => {
        const execution = running(id); if (!execution) return false;
        execution.state = state; execution.outcome = outcome; execution.stage = stage;
        execution.turn.state = `${state}/${outcome}/${stage}`; execution.turn.finishedAt = Date.now(); return true;
      });
    },
  };

  // The 0220 readiness read (predecessor rule + four-state frontier) and the 0221 recovery port.
  const readiness = { readiness: async (userId: string, _sessionId: string, turnId: string) => {
    await sleep(DB_MS);
    const turn = byId.get(turnId)!;
    const now = Date.now();
    if (turn.firstReadinessAt === undefined) turn.firstReadinessAt = now;
    if (turn.lastAnswer && turn.lastAnswer.reason !== 'ready') turn.wait[turn.lastAnswer.reason] += now - turn.lastAnswer.at;
    const own = finalizedByUser.get(userId) ?? [];
    let start = firstOpen.get(userId) ?? 0;
    while (start < own.length && own[start].index !== turn.index && (executions.get(own[start].id)?.state ?? 'RUNNING') !== 'RUNNING') start++;
    firstOpen.set(userId, start);
    let pending: Turn | undefined;
    if (!scenario.noPredecessorRule) for (let i = start; i < own.length && own[i] !== turn; i++) { const execution = executions.get(own[i].id); if (!execution || execution.state === 'RUNNING') { pending = own[i]; break; } }
    const frontier = est.frontier(turn);
    const reason = pending ? 'predecessor' : frontier === 'PENDING' ? 'pending' : frontier === 'NOT_ESTABLISHED' ? 'not_established' : 'ready';
    turn.lastAnswer = { reason, at: now };
    return { frontier, pendingPredecessorTurnId: pending?.id ?? null };
  } };
  const recovery: FrontierRecoveryPort = { recover: async subject => { await sleep(DB_MS); return est.recover(byId.get(subject.turnId)!); } };

  // The instances.
  const controls: InstanceControl[] = [];
  const consumers: PostResponseIntelligenceConsumerService[] = [];
  const runs: Promise<void>[] = [];
  const priorConcurrency = process.env.POST_RESPONSE_CONCURRENCY;
  const priorHold = [process.env.POST_RESPONSE_HOLD_LIMIT, process.env.POST_RESPONSE_USER_HOLD_LIMIT] as const;
  if (scenario.holdLimit !== undefined) process.env.POST_RESPONSE_HOLD_LIMIT = String(scenario.holdLimit);
  if (scenario.userHoldLimit !== undefined) process.env.POST_RESPONSE_USER_HOLD_LIMIT = String(scenario.userHoldLimit);
  if (scenario.concurrency !== undefined) process.env.POST_RESPONSE_CONCURRENCY = String(scenario.concurrency); else delete process.env.POST_RESPONSE_CONCURRENCY;
  for (let n = 0; n < scenario.instances; n++) {
    const control: InstanceControl = { frozenUntil: 0, dead: false }; controls.push(control);
    const hold = holdFor(control);
    const db = async (count = 1) => { for (let i = 0; i < count; i++) await sleep(DB_MS); await hold(); };
    const freeOrDb = async (turn: Turn, count: number, hiddenIn: 'BRAIN' | 'BRANCH') => {
      if (hiddenIn === 'BRAIN' && (m2 === 'BRAIN' || m2 === 'BOTH')) { await hold(); return; }
      if (hiddenIn === 'BRANCH' && (m2 === 'BRANCHES' || m2 === 'BOTH') && !turn.m2Branch.joined) { turn.m2Branch.hiddenMs += count * DB_MS; await hold(); return; }
      await db(count);
    };
    const provider = async (turn: Turn, stage: string, latencyMs: number, timeoutMs: number, hidden = false) => {
      turn.providerCalls.set(stage, (turn.providerCalls.get(stage) ?? 0) + 1);
      const spent = Math.min(latencyMs, timeoutMs);
      if (hidden) turn.m2Branch.hiddenMs += spent; else { await sleep(spent); turn.providerMs += spent; }
      await hold();
      turn.lastProviderEndAt = Date.now();
      // OC-B: an answered post-response provider call is the accounting boundary's SUCCEEDED settlement (BACKOFF_EVIDENCE).
      if (latencyMs <= timeoutMs) est.providerAnswered();
      return latencyMs <= timeoutMs;
    };
    const turnOf = (context: { sourceTurnId: string }) => byId.get(context.sourceTurnId)!;
    const authority = { authorize: async (event: { subject_user_id: string; subject_session_id: string; subject_turn_id: string }) => { await db(3); return { outcome: 'AUTHORIZED', context: { userId: event.subject_user_id, sessionId: event.subject_session_id, sourceTurnId: event.subject_turn_id } }; } };
    const enrichment = {
      readCanonicalSourceTurn: async (context: { sourceTurnId: string; sessionId: string }) => { await db(); return { id: context.sourceTurnId, session_id: context.sessionId, role: 'USER', status: 'COMPLETED', source_turn_id: null, content: 'I keep postponing the thing that matters most to me.', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT' }; },
      // 0220: the housekeeping opens the session capture only when it has work (none here): no clock advance.
      reevaluateWithdrawnHypothesisEvidence: async (context: { sourceTurnId: string }) => { await freeOrDb(turnOf(context), 1, 'BRAIN'); return 0; },
      readHimBrainContextMaterialization: async (context: { sourceTurnId: string }) => { await freeOrDb(turnOf(context), 1, 'BRAIN'); return { code: 'NO_HIM_BRAIN_CONTEXT' }; },
      evaluateAndWriteMemory: async (context: { sourceTurnId: string }) => {
        const turn = turnOf(context); await db(3);
        if (turn.plan.cls === 'ACK') return { decision: 'SKIP' };
        clockWrite(turn); wrote(turn, 'memory_record');
        return { decision: 'WRITE', type: 'GOAL', memoryId: randomUUID(), evidenceId: `memory:${randomUUID()}` };
      },
      readTurnIsMemoryCommand: async (context: { sourceTurnId: string }) => { await db(); return false; },
      evaluateGenerationEligibility: async (context: { sourceTurnId: string }) => {
        await db();
        return turnOf(context).plan.cls === 'ACK' ? { eligibility: { status: 'NOT_ELIGIBLE', reason: 'NO_ELIGIBLE_EVIDENCE' } }
          : { eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' }, triggerClassification: { classification: 'TRIGGER', reason: 'MODEL_JUDGED' }, eligibleEvidence: [] };
      },
      readTurnVoiceProvenance: async () => { await db(); return { asrConfidenceBand: 'HIGH' }; },
      readHimHypothesisGenerationContext: async (context: { sourceTurnId: string }) => { const turn = turnOf(context); await m2Join(turn); await db(); return { contractVersion: 1, source: 'HIM_STRUCTURED_STATE', contextKind: 'CONVERSATION_SESSION', metrics: [] }; },
      generateHypothesisCandidatePlan: async (context: { sourceTurnId: string }, _request: unknown, generator: { generate(request: unknown): Promise<unknown> }) => { await db(3); await generator.generate(context.sourceTurnId); return { code: 'NO_ACCEPTED_CANDIDATES' }; },
    };
    const extraction = { extract: async (input: { currentTurn: { id: string; sessionId: string } }) => {
      const turn = byId.get(input.currentTurn.id)!;
      if (!await provider(turn, 'INTENT', turn.plan.lat.I, DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS)) throw new HypothesisIntentExtractionProviderError('TIMEOUT'); /* CTKL-01 Task 6 PO-A1: the real service re-throws a transport failure */
      const sessionId = input.currentTurn.sessionId;
      return { status: 'AUTHORIZED', intent: { problem: { text: 'p', source: 'CURRENT_USER_TURN', sourceTurnId: input.currentTurn.id }, domain: 'GENERAL', scope: { kind: 'CONVERSATION_SESSION', sessionId, serialized: `CONVERSATION_SESSION:${sessionId}` }, evidenceIds: [`memory:${randomUUID()}`] } };
    } };
    const assembler = { assemble: () => ({ status: 'READY', request: { problem: 'p', domain: 'GENERAL', scope: 'CONVERSATION_SESSION:x', evidenceIds: [] } }) };
    // The bound generator: one transport bounded by the 10 s HCG timeout; a timeout THROWS (BrainHypothesisCandidateGenerator).
    const generator = { generate: async (turnId: unknown) => { const turn = byId.get(turnId as string)!; if (!await provider(turn, 'CANDIDATE', turn.plan.lat.C, DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS)) throw Object.assign(new Error('TIMEOUT'), { code: 'TIMEOUT' }); return []; } };
    const association = {
      prepare: async (context: { sourceTurnId: string }, evidenceId: string) => { const turn = turnOf(context); if (m2 === 'BRANCHES' || m2 === 'BOTH') turn.m2Branch.startedAt = Date.now(); await freeOrDb(turn, 2, 'BRANCH'); return { status: 'PREPARED', snapshot: { evidenceId } }; },
      proposeAndAuthorize: async (event: { subject_turn_id: string }, _context: unknown, snapshot: { evidenceId: string }) => {
        const turn = byId.get(event.subject_turn_id)!;
        const hidden = (m2 === 'BRANCHES' || m2 === 'BOTH') && !turn.m2Branch.joined;
        await provider(turn, 'ASSOCIATION', turn.plan.lat.A, DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS, hidden);
        await freeOrDb(turn, 5, 'BRANCH'); // the authority reread (3) and the same parallel reads (depth 2)
        return turn.plan.cls === 'CORRECTION'
          ? { status: 'AUTHORIZED', commands: [{ hypothesisId: randomUUID(), expectedVersion: 1, evidenceId: snapshot.evidenceId, evidenceRole: 'CONTRADICTING' }] }
          : { status: 'NO_ASSOCIATION' };
      },
    };
    const understanding = {
      prepare: async (context: { sourceTurnId: string }) => { const turn = turnOf(context); await db(5); return turn.plan.cls === 'ACK' ? null : { turnId: context.sourceTurnId, voiceBand: 'HIGH' }; },
      propose: async (plan: { turnId: string }) => { const turn = byId.get(plan.turnId)!; await provider(turn, 'UNDERSTANDING', turn.plan.lat.U, DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS); return { items: [], index: [], corrections: [], reaffirmed: [], ended: [], forget: [] }; },
      withoutOtherPeople: (command: unknown) => command,
    };
    const dispatcher = new PostResponseIntelligenceDispatcherService(heldBy(repository, hold) as never, authority as never, enrichment as never, extraction as never, assembler as never, generator as never, association as never, new PostResponseProviderBudgetService(), undefined, understanding as never);
    const dispatch = dispatcher.dispatch.bind(dispatcher);
    dispatcher.dispatch = async (raw: string, options?: Parameters<typeof dispatch>[1]) => {
      const event = JSON.parse(raw) as { subject_turn_id: string; subject_user_id: string };
      const turn = byId.get(event.subject_turn_id)!;
      if ((inFlight.get(turn.id) ?? 0) > 0) overlappingDispatches++;
      inFlight.set(turn.id, (inFlight.get(turn.id) ?? 0) + 1);
      runningPerUser.set(turn.userId, (runningPerUser.get(turn.userId) ?? 0) + 1);
      maxConcurrentPerUser = Math.max(maxConcurrentPerUser, runningPerUser.get(turn.userId)!);
      const record: { start: number; end?: number; instance: number } = { start: Date.now(), instance: n + 1 };
      turn.dispatches.push(record);
      loadChange(n, 1);
      try { return await dispatch(raw, options); }
      finally { record.end = Date.now(); loadChange(n, -1); inFlight.set(turn.id, inFlight.get(turn.id)! - 1); runningPerUser.set(turn.userId, runningPerUser.get(turn.userId)! - 1); }
    };
    const telemetry = {
      recordPostResponseDispatch: (operation: string, outcome: string) => { const key = `${operation}:${outcome}`; telemetryCounts[key] = (telemetryCounts[key] ?? 0) + 1; },
      recordPostResponseReadinessWait: (reason: string, outcome: string, ms: number) => { readinessWaitSamples.push({ reason, outcome, ms }); },
    };
    const gate = new DatabasePostResponseBackgroundGate(permits);
    const enter = gate.enter.bind(gate);
    gate.enter = async (envelope: string) => {
      const started = Date.now();
      try { return await enter(envelope); } finally { const turn = byId.get((JSON.parse(envelope) as { subject_turn_id: string }).subject_turn_id); if (turn && Date.now() > started) turn.gateWaits.push({ start: started, end: Date.now() }); }
    };
    const consumer = new PostResponseIntelligenceConsumerService(stream.consumer(`api-${n + 1}`, control), dispatcher, telemetry as never, gate, heldBy(readiness, hold), heldBy(recovery, hold));
    consumers.push(consumer);
    runs.push((consumer as unknown as { run(): Promise<void> }).run());
  }
  if (priorConcurrency === undefined) delete process.env.POST_RESPONSE_CONCURRENCY; else process.env.POST_RESPONSE_CONCURRENCY = priorConcurrency;
  if (priorHold[0] === undefined) delete process.env.POST_RESPONSE_HOLD_LIMIT; else process.env.POST_RESPONSE_HOLD_LIMIT = priorHold[0];
  if (priorHold[1] === undefined) delete process.env.POST_RESPONSE_USER_HOLD_LIMIT; else process.env.POST_RESPONSE_USER_HOLD_LIMIT = priorHold[1];
  // B1 model switch: the frontier wake reaches every connected instance on the lane-done channel, like a delivery's. SHIPPED
  // (T6-B follow-up 2): the worker-owned items only; 'true' models the written request path announcing too (not shipped).
  const wake = scenario.frontierWake ?? 'WORKER';
  if (wake === true) est.onFrontierFinal = turn => stream.announce(turn.userId);
  else if (wake === 'WORKER') est.onWorkerFrontierFinal = turn => stream.announce(turn.userId);

  // The conversations: finalization (CTC outbox row) -> establishment; the publisher 500 ms later.
  scenario.sessions.forEach(spec => {
    const userId = nextId(), sessionId = nextId();
    const sessionTurns: Turn[] = [];
    spec.plans.forEach((plan, index) => {
      const turn: Turn = { id: nextId(), userId, sessionId, kind: spec.kind, label: spec.label, index, plan, finalizedAt: startedAt + plan.end, est: 'REQUEST', durable: false, providerFree: false,
        wait: { predecessor: 0, pending: 0, not_established: 0 }, dispatches: [], providerCalls: new Map(), writes: new Map(), attempts: 0,
        m2Branch: { hiddenMs: 0, joined: false, firstGapSyncSeen: false, updateBatchRan: false },
        estLog: [], unheld: [], gateWaits: [], providerMs: 0 };
      turns.push(turn); byId.set(turn.id, turn); sessionTurns.push(turn);
      setTimeout(() => {
        const own = finalizedByUser.get(userId) ?? []; own.push(turn); finalizedByUser.set(userId, own);
        // OC-B (BACKOFF_EVIDENCE): the turn's reply was generated by the selected provider (its SUCCEEDED settlement, counted at the
        // latest instant it can have happened - the exchange's close / the written reply's commit).
        est.providerAnswered();
        est.finalized(turn, sessionTurns);
        setTimeout(() => { turn.publishedAt = Date.now(); stream.publish(turn.id, envelopeOf(turn)); }, PUBLISHER_DELAY_MS);
      }, plan.end);
    });
  });
  let inFlightAtFaults = 0;
  for (const fault of scenario.faults ?? []) {
    setTimeout(() => {
      inFlightAtFaults += turns.reduce((a, turn) => a + turn.dispatches.filter(d => d.instance === fault.instance && d.end === undefined).length, 0);
      const control = controls[fault.instance - 1]; if (fault.kind === 'die') control.dead = true; else control.frozenUntil = Date.now() + (fault.forMs ?? 0);
    }, fault.atMs);
  }
  const lastEnd = Math.max(...scenario.sessions.flatMap(s => s.plans.map(p => p.end)));
  const series: Array<{ at: number; outstanding: number }> = [];
  const sampler = setInterval(() => series.push({ at: Date.now() - startedAt, outstanding: stream.outstanding() }), SAMPLE_MS);
  // Run until every published turn is acknowledged (or the drain window closes), in 60 s slices.
  const deadline = lastEnd + scenario.drainMs;
  await jest.advanceTimersByTimeAsync(lastEnd + PUBLISHER_DELAY_MS + 1_000);
  while (Date.now() - startedAt < deadline && (stream.outstanding() > 0 || stream.records.length < turns.length)) await jest.advanceTimersByTimeAsync(60_000);
  clearInterval(sampler);
  const alive = consumers.map((consumer, index) => ({ consumer, run: runs[index], dead: controls[index].dead })).filter(instance => !instance.dead);
  const stopping = Promise.all(alive.map(instance => instance.consumer.onModuleDestroy().catch(() => undefined)));
  const stopped = Promise.all([...alive.map(instance => instance.run), stopping]);
  await jest.advanceTimersByTimeAsync(120_000);
  est.stopped = true;
  await stopped;
  return { label: scenario.label, turns, series, lastFinalizedAt: startedAt + lastEnd, establishment: { ...est.stats }, stream: { ...stream.stats }, pendingAtEnd: stream.pendingAtEnd(), unacked: stream.outstanding(), overlappingDispatches, maxConcurrentPerUser, telemetry: telemetryCounts, permitWaits: permitStats.permitWaits, readinessWaitSamples, startedAt, inFlightAtFaults, instanceLoad, concurrency: scenario.concurrency ?? 4 };
}

const envelopeOf = (turn: Turn) => JSON.stringify({
  event_id: randomUUID(), event_type: 'ConversationTurnCompleted', event_version: '2.0', occurred_at: new Date().toISOString(), producer: 'conversation-service',
  subject_user_id: turn.userId, subject_session_id: turn.sessionId, subject_turn_id: turn.id, correlation_id: null, causation_id: null, classification: 'SENSITIVE',
  schema_ref: 'qandeel.runtime.conversation-turn-completed.v2',
  payload: { user_id: turn.userId, session_id: turn.sessionId, source_turn_id: turn.id, terminal_status: 'COMPLETED', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT', orchestration_id: null, safety_disposition: 'ALLOW' },
  contains_content: false, retention_class: 'OPERATIONAL_EVENT_V1',
});

// ---------------------------------------------------------------------------------------------------------------------
// Metrics.
// ---------------------------------------------------------------------------------------------------------------------
/** Legitimate terminal outcomes: completed, an honest skip, or a quarantine of an INJECTED provider timeout (by design). */
const LEGITIMATE = new Set(['COMPLETED/COMPLETED/DONE', 'SKIPPED/NOT_ELIGIBLE/ELIGIBILITY_NO_ELIGIBLE_EVIDENCE', 'SKIPPED/FRONTIER_NOT_ESTABLISHED/FRONTIER_NEVER']);
const PROVIDER_TIMEOUT_QUARANTINE = 'QUARANTINED/INDETERMINATE_EFFECT/CANDIDATE_PROVIDER';
const FENCED_FAULT_QUARANTINE = 'QUARANTINED/INDETERMINATE_EFFECT/EFFECT_RECOVERY';

function windowMeans(series: readonly { at: number; outstanding: number }[], activeMs: number, parts: number): number[] {
  const active = series.filter(s => s.at <= activeMs);
  const size = activeMs / parts;
  return Array.from({ length: parts }, (_, i) => mean(active.filter(s => s.at > i * size && s.at <= (i + 1) * size).map(s => s.outstanding)));
}
function slopePer10Min(series: readonly { at: number; outstanding: number }[], activeMs: number): number {
  const pts = series.filter(s => s.at <= activeMs);
  if (pts.length < 2) return 0;
  const mx = pts.reduce((a, p) => a + p.at, 0) / pts.length, my = pts.reduce((a, p) => a + p.outstanding, 0) / pts.length;
  const num = pts.reduce((a, p) => a + (p.at - mx) * (p.outstanding - my), 0), den = pts.reduce((a, p) => a + (p.at - mx) ** 2, 0);
  return Math.round(num / den * 600_000 * 100) / 100;
}

// ---------------------------------------------------------------------------------------------------------------------
// B1: the per-turn wait decomposition along the critical path (MODELLED). A turn's end-to-end lag (finalized -> terminal) is
// cut into the intervals that bound it: the publisher; until it may start, whichever came LAST of its frontier (its
// establishment timeline) and its predecessor's terminal (then the predecessor's own lifeline, recursively - the required
// per-user causal chain); after it may start, the time its entry was unheld (unread, or let go until a reclaim), the permit,
// the dispatch prologue, the time its holder was at capacity, and the rest (detection: backoff / hand-off); then its own
// execution (provider time, database round trips, in-process retry waits). Every millisecond lands in exactly one bucket.
// ---------------------------------------------------------------------------------------------------------------------
const WAIT_BUCKETS = ['publish', 'estOrder', 'estScan', 'estPark', 'estCompute', 'estRetry', 'estRecovery', 'estOther', 'unread', 'released', 'capacity', 'permit', 'detect', 'prologue', 'provider', 'db', 'retryWait'] as const;
type WaitBucket = typeof WAIT_BUCKETS[number];
type WaitCause = 'SOFTWARE_WAIT' | 'REQUIRED_ORDER' | 'PROVIDER' | 'CAPACITY' | 'INFRASTRUCTURE';
/** The cause classes the Product Owner asked for: software waiting / required order / provider / capacity (and fixed infrastructure). */
const CAUSE_OF: Record<WaitBucket, WaitCause> = {
  publish: 'INFRASTRUCTURE', estOrder: 'REQUIRED_ORDER', estScan: 'SOFTWARE_WAIT', estPark: 'PROVIDER', estCompute: 'PROVIDER', estRetry: 'PROVIDER',
  estRecovery: 'SOFTWARE_WAIT', estOther: 'INFRASTRUCTURE', unread: 'SOFTWARE_WAIT', released: 'SOFTWARE_WAIT', capacity: 'CAPACITY', permit: 'CAPACITY',
  detect: 'SOFTWARE_WAIT', prologue: 'INFRASTRUCTURE', provider: 'PROVIDER', db: 'INFRASTRUCTURE', retryWait: 'SOFTWARE_WAIT',
};
interface Decomposition { readonly buckets: Record<WaitBucket, number>; chainMs: number; readonly totalMs: number }
const overlapMs = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
/** [a, b] minus the given intervals. */
function subtract(a: number, b: number, cuts: ReadonlyArray<{ start: number; end: number }>): Array<[number, number]> {
  let parts: Array<[number, number]> = b > a ? [[a, b]] : [];
  for (const cut of cuts) {
    parts = parts.flatMap(([x, y]): Array<[number, number]> => {
      if (cut.end <= x || cut.start >= y) return [[x, y]];
      const kept: Array<[number, number]> = [];
      if (cut.start > x) kept.push([x, cut.start]);
      if (cut.end < y) kept.push([cut.end, y]);
      return kept;
    });
  }
  return parts;
}
/** Time inside [a, b] during which the instance ran at least `k` dispatches. */
function atCapacityMs(load: ReadonlyArray<{ at: number; running: number }>, k: number, a: number, b: number): number {
  let total = 0;
  for (let i = 0; i < load.length; i++) {
    const from = load[i].at, to = i + 1 < load.length ? load[i + 1].at : Number.POSITIVE_INFINITY;
    if (load[i].running >= k) total += overlapMs(from, to, a, b);
  }
  return total;
}
function emptyBuckets(): Record<WaitBucket, number> { return Object.fromEntries(WAIT_BUCKETS.map(b => [b, 0])) as Record<WaitBucket, number>; }
const EST_BUCKET: Record<EstSegment, WaitBucket> = { order: 'estOrder', scan: 'estScan', park: 'estPark', compute: 'estCompute', retry: 'estRetry', recovery: 'estRecovery' };
function decompose(r: SimResult): Map<string, Decomposition> {
  const predecessor = new Map<string, Turn | undefined>();
  const byUser = new Map<string, Turn[]>();
  for (const turn of r.turns) { const own = byUser.get(turn.userId) ?? []; own.push(turn); byUser.set(turn.userId, own); }
  for (const own of byUser.values()) { own.sort((a, b) => a.index - b.index); own.forEach((turn, i) => predecessor.set(turn.id, own[i - 1])); }
  const attribute = (turn: Turn, from: number, to: number, acc: Decomposition, depth: number): void => {
    if (to <= from || turn.acquiredAt === undefined || turn.finishedAt === undefined) return;
    const put = (bucket: WaitBucket, ms: number) => { if (ms <= 0) return; acc.buckets[bucket] += ms; if (depth > 0) acc.chainMs += ms; };
    const add = (bucket: WaitBucket, a: number, b: number) => put(bucket, overlapMs(a, b, from, to));
    const F = turn.finalizedAt, P = turn.publishedAt ?? F, A = turn.acquiredAt, Z = turn.finishedAt;
    const pred = predecessor.get(turn.id);
    const Q = pred?.finishedAt ?? Number.NEGATIVE_INFINITY;
    const FF = turn.frontierFinalAt ?? A;
    const R = Math.min(A, Math.max(P, FF, Q));
    add('publish', F, P);
    if (R > P) {
      if (FF >= Q || !pred) {
        let covered = 0;
        for (const seg of turn.estLog) { const a = Math.max(seg.start, P), b = Math.min(seg.end, R); add(EST_BUCKET[seg.kind], a, b); covered += overlapMs(a, b, from, to); }
        put('estOther', overlapMs(P, R, from, to) - covered);
      } else attribute(pred, Math.max(P, from), Math.min(R, to), acc, depth + 1);
    }
    if (A > R) {
      const acquiring = turn.dispatches.find(d => d.start <= A && (d.end ?? Number.POSITIVE_INFINITY) >= A);
      const unheld = turn.unheld.filter(u => u.end > R && u.start < A);
      for (const u of unheld) add(u.kind, Math.max(u.start, R), Math.min(u.end, A));
      const gates = turn.gateWaits.filter(g => g.end > R && g.start < A);
      for (const g of gates) add('permit', Math.max(g.start, R), Math.min(g.end, A));
      const prologue = acquiring ? { start: Math.max(acquiring.start, R), end: A } : { start: A, end: A };
      add('prologue', prologue.start, prologue.end);
      const load = r.instanceLoad[(acquiring?.instance ?? 1) - 1];
      for (const [a, b] of subtract(R, A, [...unheld, ...gates, prologue])) {
        const x = Math.max(a, from), y = Math.min(b, to);
        if (y <= x) continue;
        const capacity = atCapacityMs(load, r.concurrency, x, y);
        put('capacity', capacity); put('detect', (y - x) - capacity);
      }
    }
    const runs = turn.dispatches.filter(d => d.end !== undefined && d.end > A && d.start < Z).map(d => ({ start: Math.max(d.start, A), end: Math.min(d.end!, Z) }));
    const running = runs.reduce((a, d) => a + (d.end - d.start), 0);
    const providerShare = running > 0 ? Math.min(1, turn.providerMs / running) : 0;
    for (const d of runs) { const ms = overlapMs(d.start, d.end, from, to); put('provider', ms * providerShare); put('db', ms * (1 - providerShare)); }
    for (const [a, b] of subtract(A, Z, runs)) add('retryWait', a, b);
  };
  const out = new Map<string, Decomposition>();
  for (const turn of r.turns) {
    if (turn.finishedAt === undefined) continue;
    const acc: Decomposition = { buckets: emptyBuckets(), chainMs: 0, totalMs: turn.finishedAt - turn.finalizedAt };
    attribute(turn, turn.finalizedAt, turn.finishedAt, acc, 0);
    out.set(turn.id, acc);
  }
  return out;
}
/** Mean seconds per bucket and per cause, the share of the lag spent inside predecessors (the per-user chain), and the closure check. */
function waitProfile(r: SimResult, filter: (turn: Turn) => boolean = () => true) {
  const d = decompose(r);
  const rows = r.turns.filter(turn => filter(turn) && d.has(turn.id)).map(turn => d.get(turn.id)!);
  const n = Math.max(1, rows.length);
  const lag = rows.reduce((a, x) => a + x.totalMs, 0) / n;
  const buckets = Object.fromEntries(WAIT_BUCKETS.map(b => [b, sec(rows.reduce((a, x) => a + x.buckets[b], 0) / n)])) as Record<WaitBucket, number>;
  const causes: Partial<Record<WaitCause, number>> = {};
  for (const b of WAIT_BUCKETS) causes[CAUSE_OF[b]] = (causes[CAUSE_OF[b]] ?? 0) + rows.reduce((a, x) => a + x.buckets[b], 0) / n;
  const unexplainedMs = rows.reduce((a, x) => a + Math.abs(x.totalMs - WAIT_BUCKETS.reduce((s2, b) => s2 + x.buckets[b], 0)), 0) / n;
  return {
    turns: rows.length, meanLagSec: sec(lag), buckets,
    causesSec: Object.fromEntries(Object.entries(causes).map(([k, v]) => [k, sec(v ?? 0)])) as Record<WaitCause, number>,
    causesShare: Object.fromEntries(Object.entries(causes).map(([k, v]) => [k, lag > 0 ? Math.round((v ?? 0) / lag * 1000) / 1000 : 0])) as Record<WaitCause, number>,
    perUserChainShare: lag > 0 ? Math.round(rows.reduce((a, x) => a + x.chainMs, 0) / n / lag * 1000) / 1000 : 0,
    unexplainedMsPerTurn: Math.round(unexplainedMs),
  };
}

interface Metrics {
  turns: number; outcomes: Record<string, number>; lost: number; neverTerminal: number; injectedTimeouts: number; providerTimeoutQuarantines: number; fencedFaultQuarantines: number;
  duplicateProviderCalls: number; duplicateKnowledgeWrites: number; overlappingDispatches: number; maxConcurrentPerUser: number; orderViolations: number; terminalOrderViolations: number;
  attemptsAboveOne: number; unacked: number; pendingAtEnd: number;
  outstanding: { max: number; byThird: number[]; byQuarter: number[]; slopePer10Min: number }; drainAfterLastTurnSec: number; drainExcludingCeilingSec: number;
  recovery: Record<string, number>;
  dist: Record<string, ReturnType<typeof dist>>;
  staleTurnsAtReply: ReturnType<typeof dist>; knowledgeLagSec: ReturnType<typeof dist>;
  perUser: Array<{ label: string; kind: Kind; turns: number; lagP50: number; lagP95: number; lagMax: number; computeMean: number }>;
  worstTurns: Array<Record<string, unknown>>;
}
function metricsOf(r: SimResult): Metrics {
  const t = r.turns;
  const outcomes: Record<string, number> = {};
  for (const turn of t) { const key = turn.state ?? 'NO_TERMINAL'; outcomes[key] = (outcomes[key] ?? 0) + 1; }
  const injectedTimeouts = t.filter(turn => turn.plan.lat.C > DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS && (turn.providerCalls.get('CANDIDATE') ?? 0) > 0).length;
  const providerTimeoutQuarantines = outcomes[PROVIDER_TIMEOUT_QUARANTINE] ?? 0;
  const fencedFaultQuarantines = outcomes[FENCED_FAULT_QUARANTINE] ?? 0;
  const lost = t.filter(turn => !turn.state || !(LEGITIMATE.has(turn.state) || turn.state === PROVIDER_TIMEOUT_QUARANTINE)).length;
  // Per-user order: the dispatch that acquired each execution, and its terminal, follow turn order.
  let orderViolations = 0, terminalOrderViolations = 0;
  const users = new Map<string, Turn[]>();
  for (const turn of t) { const own = users.get(turn.userId) ?? []; own.push(turn); users.set(turn.userId, own); }
  for (const own of users.values()) {
    const sorted = [...own].sort((a, b) => a.index - b.index);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].acquiredAt !== undefined && sorted[i - 1].acquiredAt !== undefined && sorted[i].acquiredAt! < sorted[i - 1].acquiredAt!) orderViolations++;
      if (sorted[i].acquiredAt !== undefined && sorted[i - 1].finishedAt !== undefined && sorted[i].acquiredAt! < sorted[i - 1].finishedAt!) terminalOrderViolations++;
    }
  }
  const lastPublish = Math.max(...t.map(turn => turn.publishedAt ?? 0));
  const ackOf = new Map<string, number>(); // filled from finishedAt + the ack; use the stream's records through publishedAt order
  void ackOf;
  const done = t.filter(turn => turn.finishedAt !== undefined);
  const ceilingTurns = new Set(t.filter(turn => turn.plan.est === 'CRASH' && turn.index === Math.max(...t.filter(o => o.userId === turn.userId).map(o => o.index))).map(turn => turn.id));
  const lastFinish = Math.max(...t.map(turn => turn.finishedAt ?? Number.POSITIVE_INFINITY));
  const lastFinishExCeiling = Math.max(...t.filter(turn => !ceilingTurns.has(turn.id)).map(turn => turn.finishedAt ?? Number.POSITIVE_INFINITY));
  const activeMs = r.lastFinalizedAt - r.startedAt;
  const queueWait = done.filter(turn => turn.acquiredAt !== undefined && turn.publishedAt !== undefined).map(turn => turn.acquiredAt! - turn.publishedAt!);
  const compute = done.map(turn => turn.dispatches.reduce((a, d) => a + ((d.end ?? d.start) - d.start), 0));
  const staleTurns: number[] = [], knowledgeLag: number[] = [];
  for (const own of users.values()) {
    const sorted = [...own].sort((a, b) => a.index - b.index);
    for (const turn of sorted) {
      if (turn.finishedAt === undefined) continue;
      knowledgeLag.push(turn.finishedAt - turn.finalizedAt);
      // Later turns of this person whose reply context was read before turn N's knowledge was durable.
      staleTurns.push(sorted.filter(m => m.index > turn.index && m.finalizedAt - m.plan.replyMs < turn.finishedAt!).length);
    }
  }
  const perUser = [...users.values()].map(own => {
    const lags = own.filter(turn => turn.finishedAt !== undefined).map(turn => turn.finishedAt! - turn.finalizedAt);
    const comp = own.map(turn => turn.dispatches.reduce((a, d) => a + ((d.end ?? d.start) - d.start), 0));
    return { label: own[0].label, kind: own[0].kind, turns: own.length, lagP50: sec(pct(lags, 50)), lagP95: sec(pct(lags, 95)), lagMax: sec(lags.length ? Math.max(...lags) : 0), computeMean: sec(mean(comp)) };
  });
  const dupProvider = t.reduce((a, turn) => a + [...turn.providerCalls.values()].filter(c => c > 1).length, 0);
  const dupWrites = t.reduce((a, turn) => a + [...turn.writes.values()].filter(c => c > 1).length, 0);
  return {
    turns: t.length, outcomes, lost, neverTerminal: t.filter(turn => !turn.state).length, injectedTimeouts, providerTimeoutQuarantines, fencedFaultQuarantines,
    duplicateProviderCalls: dupProvider, duplicateKnowledgeWrites: dupWrites, overlappingDispatches: r.overlappingDispatches, maxConcurrentPerUser: r.maxConcurrentPerUser, orderViolations, terminalOrderViolations,
    attemptsAboveOne: t.filter(turn => turn.attempts > 1).length, unacked: r.unacked, pendingAtEnd: r.pendingAtEnd,
    outstanding: { max: Math.max(0, ...r.series.map(s => s.outstanding)), byThird: windowMeans(r.series, activeMs, 3), byQuarter: windowMeans(r.series, activeMs, 4), slopePer10Min: slopePer10Min(r.series, activeMs) },
    drainAfterLastTurnSec: sec(lastFinish - lastPublish), drainExcludingCeilingSec: sec(Math.max(0, lastFinishExCeiling - lastPublish)),
    recovery: {
      transientEstablishmentFailures: r.establishment.transientFailures, adoptedByNextMessage: r.establishment.adoptedByNextMessage, ceilingRecoveryAsks: r.establishment.ceilingRecoveryAsks,
      ceilingRecoveriesScheduled: r.establishment.ceilingRecoveries, parkedItems: r.establishment.parks, abandonedIntegrity: r.establishment.abandoned,
      paidProviderFailures: r.establishment.providerFailures, providerFreeUnits: r.establishment.providerFreeUnits, staleFromPostResponse: r.establishment.staleFromPostResponse,
      paidReEvaluations: r.establishment.paidReEvaluations, reclaims: r.stream.reclaims, reclaimedWhileInFlight: r.stream.reclaimedWhileInFlight, ackRefused: r.stream.ackRefused, doubleAcks: r.stream.doubleAcks,
      notReadyChecks: r.telemetry['event:not_ready'] ?? 0, retries: (r.telemetry['event:retry'] ?? 0) + (r.telemetry['event:failure'] ?? 0), deferredByPermit: r.telemetry['event:deferred'] ?? 0, valveReleases: r.telemetry['event:released'] ?? 0,
      userHoldReleases: r.telemetry['event:user_hold_released'] ?? 0, laneDonePublished: r.stream.laneDonePublished,
      ownershipLost: r.telemetry['event:ownership_lost'] ?? 0, permitWaits: r.permitWaits,
    },
    dist: {
      replyLatency: dist(t.filter(turn => turn.kind === 'TEXT').map(turn => turn.plan.replyMs)),
      timeToFirstAudio: dist(t.filter(turn => turn.kind === 'LIVE').map(turn => turn.plan.ttfaMs)),
      establishmentLag: dist(t.filter(turn => turn.establishedAt !== undefined).map(turn => turn.establishedAt! - turn.finalizedAt)),
      queueWait: dist(queueWait),
      readinessWaitPredecessor: dist(done.map(turn => turn.wait.predecessor)),
      readinessWaitPending: dist(done.map(turn => turn.wait.pending)),
      readinessWaitNotEstablished: dist(done.map(turn => turn.wait.not_established)),
      queueWaitExcludingReadiness: dist(done.filter(turn => turn.acquiredAt !== undefined && turn.publishedAt !== undefined).map(turn => Math.max(0, turn.acquiredAt! - turn.publishedAt! - turn.wait.predecessor - turn.wait.pending - turn.wait.not_established))),
      compute: dist(compute),
      // How long after the turn became startable (its frontier established and its predecessor terminal) its execution was
      // acquired: the readiness backoff (500 ms doubling to 8 s) re-checks late; includes the permit and acquire round trips.
      readinessOvershoot: dist(done.filter(turn => turn.acquiredAt !== undefined && turn.firstReadinessAt !== undefined).map(turn => {
        const predecessor = (users.get(turn.userId) ?? []).find(o => o.index === turn.index - 1);
        const readyAt = Math.max(turn.firstReadinessAt!, turn.establishedAt ?? 0, predecessor?.finishedAt ?? 0);
        return Math.max(0, turn.acquiredAt! - readyAt);
      })),
      commitLatency: dist(done.filter(turn => turn.lastProviderEndAt !== undefined).map(turn => turn.finishedAt! - turn.lastProviderEndAt!)),
      endToEndLag: dist(knowledgeLag),
      outstandingOverTime: dist(r.series.filter(s => s.at <= activeMs).map(s => s.outstanding), true),
    },
    staleTurnsAtReply: dist(staleTurns, true), knowledgeLagSec: dist(knowledgeLag),
    perUser,
    // The five slowest turns and where their time went (explains the tail).
    worstTurns: [...done].sort((a, b) => (b.finishedAt! - b.finalizedAt) - (a.finishedAt! - a.finalizedAt)).slice(0, 5).map(turn => ({
      user: turn.label, index: turn.index, cls: turn.plan.cls, est: turn.plan.est, parkSec: sec(turn.plan.parkMs), lagSec: sec(turn.finishedAt! - turn.finalizedAt),
      establishedSec: turn.establishedAt !== undefined ? sec(turn.establishedAt - turn.finalizedAt) : null, waitSec: { predecessor: sec(turn.wait.predecessor), pending: sec(turn.wait.pending), notEstablished: sec(turn.wait.not_established) },
      firstCheckSec: turn.firstReadinessAt !== undefined && turn.publishedAt !== undefined ? sec(turn.firstReadinessAt - turn.publishedAt) : null,
      queueSec: turn.acquiredAt !== undefined && turn.publishedAt !== undefined ? sec(turn.acquiredAt - turn.publishedAt) : null, dispatches: turn.dispatches.length, attempts: turn.attempts })),
  };
}

/** The evidence-based targets (proposed from this model's numbers; see the report). Each returns pass/fail with its value. */
interface TargetLimits { readonly drainSec: number; readonly drainExCeilingSec: number; readonly staleP95Turns: number; readonly knowledgeLagP95Sec: number }
function targets(m: Metrics, limits: TargetLimits) {
  const thirdsOk = m.outstanding.byThird[2] <= Math.max(m.outstanding.byThird[0], m.outstanding.byThird[1]) + 1;
  const quartersOk = m.outstanding.byQuarter[3] <= Math.max(...m.outstanding.byQuarter.slice(0, 3)) + 1;
  return {
    'T1 every turn reaches a legitimate terminal (architecture losses 0)': { pass: m.lost === 0 && m.neverTerminal === 0 && m.unacked === 0 && m.pendingAtEnd === 0, value: { lost: m.lost, neverTerminal: m.neverTerminal, unacked: m.unacked } },
    'T1b the only quarantines are the injected provider timeouts': { pass: m.providerTimeoutQuarantines === m.injectedTimeouts && m.fencedFaultQuarantines === 0, value: { providerTimeoutQuarantines: m.providerTimeoutQuarantines, injectedTimeouts: m.injectedTimeouts } },
    'T2 exactly once (provider calls, knowledge writes, dispatches)': { pass: m.duplicateProviderCalls === 0 && m.duplicateKnowledgeWrites === 0 && m.overlappingDispatches === 0 && m.recovery.doubleAcks === 0, value: { dupProvider: m.duplicateProviderCalls, dupWrites: m.duplicateKnowledgeWrites, overlaps: m.overlappingDispatches } },
    'T3 per-user order = turn order (start and terminal)': { pass: m.orderViolations === 0 && m.terminalOrderViolations === 0 && m.maxConcurrentPerUser === 1, value: { order: m.orderViolations, terminalOrder: m.terminalOrderViolations, maxConcurrentPerUser: m.maxConcurrentPerUser } },
    'T4 outstanding bounded, no upward trend (thirds and quarters)': { pass: thirdsOk && quartersOk, value: { byThird: m.outstanding.byThird, byQuarter: m.outstanding.byQuarter, slopePer10Min: m.outstanding.slopePer10Min } },
    'T5 waits consume no attempt (attempt_count stays 1)': { pass: m.attemptsAboveOne === 0, value: m.attemptsAboveOne },
    [`T6 drain after the last turn <= ${limits.drainExCeilingSec} s (ceiling-recovered last turn <= ${limits.drainSec} s)`]: { pass: m.drainExcludingCeilingSec <= limits.drainExCeilingSec && m.drainAfterLastTurnSec <= limits.drainSec, value: { drain: m.drainAfterLastTurnSec, drainExCeiling: m.drainExcludingCeilingSec } },
    [`T7 knowledge availability p95 <= ${limits.staleP95Turns} later turns and <= ${limits.knowledgeLagP95Sec} s`]: { pass: m.staleTurnsAtReply.p95 <= limits.staleP95Turns && m.knowledgeLagSec.p95 <= limits.knowledgeLagP95Sec, value: { staleP95: m.staleTurnsAtReply.p95, lagP95: m.knowledgeLagSec.p95 } },
  };
}
const allPass = (t: ReturnType<typeof targets>) => Object.values(t).every(x => x.pass);
const failing = (t: ReturnType<typeof targets>) => Object.entries(t).filter(([, x]) => !x.pass).map(([k]) => k);
const summary = (m: Metrics) => ({
  turns: m.turns, lost: m.lost, neverTerminal: m.neverTerminal, providerTimeoutQuarantines: m.providerTimeoutQuarantines, fencedFaultQuarantines: m.fencedFaultQuarantines,
  dupProvider: m.duplicateProviderCalls, dupWrites: m.duplicateKnowledgeWrites, overlaps: m.overlappingDispatches, orderViolations: m.orderViolations + m.terminalOrderViolations,
  outstanding: m.outstanding, drainSec: m.drainAfterLastTurnSec, drainExCeilingSec: m.drainExcludingCeilingSec, lagSec: m.knowledgeLagSec, staleTurnsAtReply: m.staleTurnsAtReply, outcomes: m.outcomes,
});

// The proposed targets (from the numbers of this model; MODELLED, see the report).
const LIMITS_TEXT: TargetLimits = { drainSec: 240, drainExCeilingSec: 60, staleP95Turns: 3, knowledgeLagP95Sec: 60 };
const LIMITS_LIVE: TargetLimits = { drainSec: 180, drainExCeilingSec: 180, staleP95Turns: 12, knowledgeLagP95Sec: 135 };
/** A: RE-ANCHORED by CTKL-01 T6-B R3 (review item 3a): every single-person run must meet EVERY target (the targets are
 * unchanged and asserted, never pinned as passing). The one known miss is an explicitly named OPEN DEFECT (house precedent:
 * it.failing, which turns red the day the defect is fixed): the one-person 60-min live call misses T7 (knowledge availability
 * p95 <= 12 later turns and <= 135 s). It is NOT fixed by the R3 recovery signal - a single person's parked item has no other
 * session to signal its recovery - and the target value stays as set. */
const A_OPEN_DEFECTS: Record<string, string> = {
  // FIXED by TASK 6 OC-B (QAN-BL-INTEL-14): was 'LIVE 60': 'T7 knowledge availability p95 <= 12 later turns and <= 135 s'
  // (stale p95 13, lag p95 147.2 s). The exact software wait was the parked item's backoff overshoot after its outage ended
  // (113 s over eight parks); the recovery signal now fires on the event that unblocks it - an answer of the selected
  // provider, the person's own reply and post-response stages included - and LIVE 60 meets every target, unchanged.
};
/** B: the stability / fairness verdict of every configuration as measured (MODELLED) - pinned; see the report. Re-anchored after
 * the defect 1 / 2 fixes (hold limits, lane-done hand-off) and the FIFO correction of the fake reader. Re-anchored again by T6-B2:
 * the per-user share is enforced only when the hold is full, so 8 users / 2 instances no longer sends entries back to the 30 s
 * reclaim (user-hold releases 0) and its interference verdict went from GROWING to none. Re-anchored by T6-B4 (the PARKED model
 * is 0225's backoff, no longer an ideal resume at recovery): 16 users / 3 instances at K=4 - text fair, live still INFLATED.
 * Re-anchored by T6-B follow-up 2 (the shipped worker frontier wake): 16 users / 3 instances at K=4 (offered 0.9 per slot)
 * is INFLATED for text AND live. CORRECTED by R3 (review item 8): the wake did not move inflation from one class to the other -
 * both worsened in round 2 (max text inflation 10.5 -> 26.8 s, live 147 -> 174 s); with the R3 recovery signal they are
 * 20.3 s and 135.8 s, still inflated. It is a CAPACITY limit, not a fairness defect: fair while the offered load per slot is
 * at most about 0.67 (sizing rule: K x instances >= offered load / 0.67); K=8 (0.45) is fair. */
const B_PINNED_VERDICTS: Record<string, string> = {
  '1 users / 1 instance(s) / K=4': 'aggregate stable / interference none / text fair / live fair',
  '1 users / 2 instance(s) / K=4': 'aggregate stable / interference none / text fair / live fair',
  '1 users / 3 instance(s) / K=4': 'aggregate stable / interference none / text fair / live fair',
  '2 users / 1 instance(s) / K=4': 'aggregate stable / interference none / text fair / live fair',
  '2 users / 2 instance(s) / K=4': 'aggregate stable / interference none / text fair / live fair',
  '2 users / 3 instance(s) / K=4': 'aggregate stable / interference none / text fair / live fair',
  '4 users / 1 instance(s) / K=4': 'aggregate GROWING / interference none / text fair / live fair',
  '4 users / 2 instance(s) / K=4': 'aggregate GROWING / interference none / text fair / live fair',
  '4 users / 3 instance(s) / K=4': 'aggregate GROWING / interference none / text fair / live fair',
  '8 users / 1 instance(s) / K=4': 'aggregate GROWING / interference GROWING / text INFLATED / live INFLATED',
  '8 users / 2 instance(s) / K=4': 'aggregate GROWING / interference none / text fair / live fair',
  '8 users / 3 instance(s) / K=4': 'aggregate GROWING / interference none / text fair / live fair',
  '16 users / 1 instance(s) / K=4': 'aggregate GROWING / interference GROWING / text INFLATED / live INFLATED',
  '16 users / 2 instance(s) / K=4': 'aggregate GROWING / interference GROWING / text INFLATED / live INFLATED',
  '16 users / 3 instance(s) / K=4': 'aggregate GROWING / interference GROWING / text INFLATED / live INFLATED',
  '4 users / 1 instance(s) / K=8': 'aggregate GROWING / interference none / text fair / live fair',
  '4 users / 2 instance(s) / K=8': 'aggregate GROWING / interference none / text fair / live fair',
  '8 users / 3 instance(s) / K=8': 'aggregate GROWING / interference none / text fair / live fair',
  '16 users / 3 instance(s) / K=8': 'aggregate GROWING / interference none / text fair / live fair',
};

// ---------------------------------------------------------------------------------------------------------------------
jest.setTimeout(900_000);

describe('CTKL-01 AEA - execution measurement of the corrected architecture (MODELLED; production consumer, FAKE providers)', () => {
  beforeEach(() => { jest.useFakeTimers({ now: MODEL_EPOCH_MS }); jest.spyOn(Math, 'random').mockReturnValue(0.5); idCounter = 0; delete process.env.POST_RESPONSE_CONCURRENCY; delete process.env.POST_RESPONSE_FRONTIER_WAIT_CEILING_MS; delete process.env.POST_RESPONSE_HOLD_LIMIT; delete process.env.POST_RESPONSE_USER_HOLD_LIMIT; });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  const results = new Map<string, Metrics>();

  it('pins the production facts the model relies on (consumer policy, stream calls, timeouts, the reply path, the M2 contract text)', () => {
    const consumer = readFileSync(join(__dirname, 'post-response-intelligence-consumer.service.ts'), 'utf8');
    const redis = readFileSync(join(__dirname, 'redis-post-response-consumer.ts'), 'utf8');
    expect(consumer).toContain('export const POST_RESPONSE_CONCURRENCY_DEFAULT = 4;');
    expect(consumer).toContain('export const POST_RESPONSE_READINESS_POLICY = Object.freeze({ firstBackoffMs: 500, maxBackoffMs: 8_000 });');
    expect(consumer).toContain('export const POST_RESPONSE_RETRY_POLICY = Object.freeze({ firstBackoffMs: 30_000, maxBackoffMs: 30_000 });');
    expect(consumer).toContain('export const POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT = 150_000;');
    expect(consumer).toContain('await this.recoverFrontier(entry.subject);');
    expect(consumer).toContain('if (answer.pendingPredecessorTurnId !== null) {');
    expect(consumer).not.toMatch(/withSessionWriteLease|session[-_ ]write[-_ ]lease/iu);
    expect(redis).toContain(`xAutoClaim(this.stream,this.group,this.consumer,${XAUTOCLAIM_MIN_IDLE_MS},'0-0',{COUNT:${RECLAIM_COUNT}})`);
    expect(redis).toContain(`BLOCK:${READ_BLOCK_MS}}`);
    expect(consumer).toContain('export const POST_RESPONSE_HOLD_LIMIT_DEFAULT = 64;');
    expect(consumer).toContain('export const POST_RESPONSE_USER_HOLD_LIMIT_DEFAULT = 4;');
    expect(consumer).toContain('if (acked && UUID.test(entry.lane)) void this.redis.publishLaneDone?.(entry.lane)');
    expect(redis).toContain("export const POST_RESPONSE_LANE_DONE_CHANNEL='qandeel:post-response:lane-done:v1';");
    // T6-B follow-up 2: the model's default frontier wake ('WORKER') is the shipped wiring - the worker announces on
    // COMPLETE / ABANDONED_INTEGRITY and its host hands it the lane-done publisher.
    const worker = readFileSync(join(__dirname, '..', 'live-analysis', 'call-analysis.worker.ts'), 'utf8');
    const host = readFileSync(join(__dirname, '..', 'live-analysis', 'call-analysis-worker.host.ts'), 'utf8');
    expect(worker).toContain("if (settled.queueState === 'COMPLETE' || settled.queueState === 'ABANDONED_INTEGRITY') this.wakeFrontier(claim.userId);");
    expect(host).toContain('frontierSettled: laneDoneFrontierWake(this.laneDone),');
    // TASK 6 OC-B: the model's default PARKED policy (BACKOFF_EVIDENCE) is the shipped wiring - the production accounting
    // composition tells the process when a provider ANSWERED (SUCCEEDED), the host hands the analysis provider's answers to the
    // worker, whose recovery signal is no longer tied to its own commit.
    const production = readFileSync(join(__dirname, '..', 'ai-usage', 'production-ai-provider-call-accounting.ts'), 'utf8');
    const reachability = readFileSync(join(__dirname, '..', 'ai-usage', 'provider-reachability.ts'), 'utf8');
    expect(production).toContain('withProviderReachability(new TelemetryService(correlation)),');
    expect(reachability).toContain("if (outcome === 'SUCCEEDED') providerAnswered(provider);");
    expect(host).toContain('this.stopListening = providerAnsweredRecovery(this.worker, analysisProvider());');
    expect(host).toContain('if (answered === provider) worker.providerAnswered();');
    expect(worker).toMatch(/ providerAnswered\(\): void \{\s+this\.signalRecovery\(\);\s+\}/u);
    expect(worker).not.toContain("if (outcome === 'COMMITTED' && mode === 'PROVIDER') this.signalRecovery();");
    expect([DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS, DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS, DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS, DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS]).toEqual([25_000, 5_000, 5_000, 10_000]);
    // Reply latency is not on the post-response path: nothing outside the post-response module imports the consumer or the
    // dispatcher, and the text request commits the outbox row before (and independently of) any background work.
    const module = readFileSync(join(__dirname, 'post-response-intelligence.module.ts'), 'utf8');
    expect(module).toContain('PostResponseIntelligenceConsumerService');
    const conversation = readFileSync(join(__dirname, '../conversation/conversation.service.ts'), 'utf8');
    expect(conversation).not.toMatch(/post-response-intelligence-(consumer|dispatcher)/u);
    expect(conversation).toContain('return this.establishSemanticChain(userId, await this.orchestrator.orchestrate(accessToken, userId, turn, ...options));');
    // M2: the contract text the evaluation cites (QIR-005 §5.2, QHIA-012 ordering pinned by the dispatcher and its contract test).
    const qir005 = readFileSync(join(__dirname, '../../../../docs/post-response-intelligence-scheduler-provider-budget-v1.md'), 'utf8');
    expect(qir005).toContain('**QIR-005 parallelizes nothing.** Association provider is never run concurrently');
    expect(qir005).toContain('- Information Gap synchronization remains before downstream Intent/Candidate');
    const dispatcher = readFileSync(join(__dirname, 'post-response-intelligence-dispatcher.service.ts'), 'utf8');
    expect(dispatcher).toContain('const brainContext=await this.materializeHimBrainContext(execution,effects,context);');
    const brainTest = readFileSync(join(__dirname, '../../../../tests/him-brain-context-bridge-contract.test.mjs'), 'utf8');
    expect(brainTest).toContain('Brain Context materialization runs BEFORE ${later}, so a later legitimate skip can never erase it');
    const budgetTest = readFileSync(join(__dirname, '../../../../tests/post-response-intelligence-scheduler-provider-budget-v1-contract.test.mjs'), 'utf8');
    expect(budgetTest).toContain("violated('no provider racing or speculative fan-out exists on the post-response path');");
  });

  it('determinism: the same seed gives the same numbers', async () => {
    const run = async () => { idCounter = 0; return metricsOf(await simulate({ label: 'det', sessions: [sessionPlan('L', 'LIVE', 10 * 60_000, 101)], instances: 2, drainMs: 600_000 })); };
    const a = await run(); const b = await run();
    expect(summary(b)).toEqual(summary(a));
    expect(b.dist).toEqual(a.dist);
  });

  it('M2 input: one execution stage by stage, and the critical path under each M2 candidate (MODELLED, measured latency bands)', async () => {
    const out: Record<string, unknown> = {};
    for (const [band, lat] of [['low', { U: 1_600, A: 700, I: 1_000, C: 3_100 }], ['high', { U: 3_100, A: 800, I: 1_000, C: 6_500 }]] as const) {
      for (const cls of ['NORMAL', 'CORRECTION'] as const) {
        for (const m2 of ['NONE', 'BRAIN', 'BRANCHES', 'BOTH'] as const) {
          const plan: TurnPlan = { end: 1_000, burst: false, cls, est: 'OK', parkMs: 0, cuMs: CU_LOW, lat, replyMs: 2_000, ttfaMs: 1_500 };
          const r = await simulate({ label: 'one', sessions: [{ label: 'S', kind: 'TEXT', plans: [plan] }], instances: 1, drainMs: 300_000, m2 });
          const turn = r.turns[0];
          const d = turn.dispatches[0];
          out[`${band} / ${cls} / M2=${m2}`] = { state: turn.state, dispatchMs: d.end! - d.start, providerCalls: Object.fromEntries(turn.providerCalls), writes: Object.fromEntries(turn.writes) };
          expect(turn.state).toBe('COMPLETED/COMPLETED/DONE');
        }
      }
    }
    report('m2-single-execution', out);
    const ms = (k: string) => (out[k] as { dispatchMs: number }).dispatchMs;
    for (const band of ['low', 'high']) for (const cls of ['NORMAL', 'CORRECTION']) {
      // M2 changes no outcome, no provider call and no write - only the wall time.
      expect((out[`${band} / ${cls} / M2=BOTH`] as { writes: unknown }).writes).toEqual((out[`${band} / ${cls} / M2=NONE`] as { writes: unknown }).writes);
      expect(ms(`${band} / ${cls} / M2=BOTH`)).toBeLessThan(ms(`${band} / ${cls} / M2=NONE`));
    }
  });

  // ------------------------------------------------------------------------------------------------- A. single user
  const PROFILES = [30, 60, 90] as const;
  for (const kind of ['TEXT', 'LIVE'] as const) {
    for (const minutes of PROFILES) {
      it(`A. one user, ${kind === 'TEXT' ? 'text session' : 'live call'}, ${minutes} min: stable operating state, nothing lost or duplicated, recovery`, async () => {
        const spec = sessionPlan(`${kind}-${minutes}`, kind, minutes * 60_000, kind === 'TEXT' ? 7 : 11);
        const r = await simulate({ label: spec.label, sessions: [spec], instances: 1, drainMs: 900_000 });
        const m = metricsOf(r);
        results.set(`A ${kind} ${minutes}`, m);
        const t = targets(m, kind === 'TEXT' ? LIMITS_TEXT : LIMITS_LIVE);
        const waits = waitProfile(r);
        report(`A ${kind} ${minutes}min`, { ...summary(m), recovery: m.recovery, dist: m.dist, worstTurns: m.worstTurns, targets: t, allPass: allPass(t), waits });
        // B1: the decomposition accounts for every millisecond of every turn's lag (no unexplained time).
        expect(waits.unexplainedMsPerTurn).toBeLessThanOrEqual(1);
        // R3 (3a): every target holds, except the named OPEN DEFECT, which is asserted (failing) in its own test below.
        const defect = A_OPEN_DEFECTS[`${kind} ${minutes}`];
        expect(failing(t).filter(name => name !== defect)).toEqual([]);
        // The injected recovery paths really ran.
        if (kind === 'TEXT') { expect(m.recovery.adoptedByNextMessage).toBeGreaterThanOrEqual(1); expect(m.recovery.ceilingRecoveriesScheduled).toBe(1); expect(m.recovery.transientEstablishmentFailures).toBeGreaterThanOrEqual(1); }
        else { expect(m.recovery.providerFreeUnits).toBe(1); expect(m.recovery.paidProviderFailures).toBeGreaterThanOrEqual(3); }
        expect(m.recovery.parkedItems).toBeGreaterThanOrEqual(1);
        expect(m.recovery.abandonedIntegrity).toBe(1);
        expect(m.outcomes['SKIPPED/FRONTIER_NOT_ESTABLISHED/FRONTIER_NEVER']).toBe(1);
        expect(m.injectedTimeouts).toBeGreaterThanOrEqual(1);
        expect(m.recovery.staleFromPostResponse).toBe(0);
      });
    }
  }

  // OPEN DEFECT (R3, 3a): the target, unchanged, asserted; it.failing passes while the defect stands and fails once it is fixed.
  for (const [key, target] of Object.entries(A_OPEN_DEFECTS)) {
    it.failing(`OPEN DEFECT A ${key}: one person's ${key.toLowerCase()} min run meets ${target}`, async () => {
      const [kind, minutes] = key.split(' ') as ['TEXT' | 'LIVE', string];
      const spec = sessionPlan(`${kind}-${minutes}`, kind, Number(minutes) * 60_000, kind === 'TEXT' ? 7 : 11);
      const m = metricsOf(await simulate({ label: `OPEN DEFECT ${spec.label}`, sessions: [spec], instances: 1, drainMs: 900_000 }));
      const t = targets(m, kind === 'TEXT' ? LIMITS_TEXT : LIMITS_LIVE);
      report(`OPEN DEFECT A ${key}`, { target, value: t[target], lagSec: m.knowledgeLagSec, staleTurnsAtReply: m.staleTurnsAtReply });
      expect(failing(t)).toEqual([]);
    });
  }

  // ------------------------------------------------------------------------------- B. multi-user and multi-instance
  const mixedSessions = (users: number, minutes: number, seedBase = 500) => Array.from({ length: users }, (_, u) =>
    sessionPlan(`U${u + 1}-${u % 2 === 0 ? 'LIVE' : 'TEXT'}`, u % 2 === 0 ? 'LIVE' : 'TEXT', minutes * 60_000, seedBase + u, (u * 1_700) % 9_000, false));

  // ------------------------------------------------------------------------------- B1. where the live lag comes from
  it('B1. wait decomposition of the eight single-person live 20-min baselines (T4 / T7-strict causes, MODELLED)', async () => {
    const out: Record<string, unknown> = {};
    for (const spec of mixedSessions(16, 20).filter(x => x.kind === 'LIVE')) {
      const r = await simulate({ label: `B1 ${spec.label}`, sessions: [spec], instances: 1, drainMs: 900_000 });
      const m = metricsOf(r);
      const waits = waitProfile(r);
      out[spec.label] = { t4: targets(m, LIMITS_LIVE)['T4 outstanding bounded, no upward trend (thirds and quarters)'], stale: m.staleTurnsAtReply, lag: m.knowledgeLagSec, waits, parks: m.recovery.parkedItems, paidFailures: m.recovery.paidProviderFailures, releases: m.recovery.userHoldReleases, reclaims: m.recovery.reclaims };
      expect(waits.unexplainedMsPerTurn).toBeLessThanOrEqual(1);
    }
    report('B1 live baselines', out);
  });

  it('B1. what removing each remaining wait would buy: a frontier wake (software) and fewer / faster database round trips (MODELLED sensitivity)', async () => {
    // RE-ANCHORED by T6-B follow-up 2: 'shipped' now carries the worker frontier wake; 'no frontier wake' is round 1's shipped.
    const variants: Array<[string, Partial<Scenario>]> = [['shipped (worker frontier wake)', {}], ['no frontier wake (round 1)', { frontierWake: false }], ['frontier wake on every establishment', { frontierWake: true }], ['db 25 ms', { dbMs: 25 }], ['db 10 ms', { dbMs: 10 }]];
    const profiles = [...mixedSessions(16, 20).filter(x => x.kind === 'LIVE'), sessionPlan('LIVE-30', 'LIVE', 30 * 60_000, 11), sessionPlan('TEXT-30', 'TEXT', 30 * 60_000, 7)];
    const out: Record<string, Record<string, unknown>> = {};
    for (const [name, variant] of variants) {
      const row: Record<string, unknown> = {};
      let t4Fails = 0;
      for (const spec of profiles) {
        const r = await simulate({ label: `B1 ${name} ${spec.label}`, sessions: [spec], instances: 1, drainMs: 900_000, ...variant });
        const m = metricsOf(r);
        const t4 = targets(m, spec.kind === 'TEXT' ? LIMITS_TEXT : LIMITS_LIVE)['T4 outstanding bounded, no upward trend (thirds and quarters)'].pass;
        if (spec.label.startsWith('U') && !t4) t4Fails++;
        const w = waitProfile(r);
        row[spec.label] = { lagP50: m.knowledgeLagSec.p50, lagP95: m.knowledgeLagSec.p95, staleP50: m.staleTurnsAtReply.p50, staleP95: m.staleTurnsAtReply.p95, t4, software: w.causesSec.SOFTWARE_WAIT, detect: w.buckets.detect, computeMean: m.perUser[0].computeMean, lost: m.lost };
        expect([m.lost, m.duplicateProviderCalls, m.duplicateKnowledgeWrites, m.orderViolations + m.terminalOrderViolations]).toEqual([0, 0, 0, 0]);
      }
      row['T4 failures among the eight live baselines'] = t4Fails;
      out[name] = row;
    }
    report('B1 sensitivity', out);
  });

  it('B4. the PARKED retry policy: resume at recovery (model ideal) vs 0221 fixed 300 s vs 0225 backoff vs 0225 R3 backoff + recovery signal (MODELLED)', async () => {
    // The policy function itself, on the modelled outages (20 - 60 s): FIXED_300 waits 306 s for any of them; BACKOFF waits
    // for the first probe after the outage (probes at 2, 6, 14, 30, 62, 126, 254, 510 s, then every 300 s).
    expect([20_000, 45_000, 60_000].map(o => parkedWaitMs('FIXED_300', o))).toEqual([306_000, 306_000, 306_000]);
    expect([20_000, 45_000, 60_000].map(o => parkedWaitMs('BACKOFF', o))).toEqual([30_000, 62_000, 62_000]);
    expect([400_000, 3_600_000].map(o => parkedWaitMs('BACKOFF', o))).toEqual([510_000, 3_810_000]);
    // BACKOFF_WAKE's and BACKOFF_EVIDENCE's wait without a signal is BACKOFF's (their upper bound).
    expect([20_000, 45_000, 60_000, 400_000].map(o => parkedWaitMs('BACKOFF_WAKE', o))).toEqual([30_000, 62_000, 62_000, 510_000]);
    expect([20_000, 45_000, 60_000, 400_000].map(o => parkedWaitMs('BACKOFF_EVIDENCE', o))).toEqual([30_000, 62_000, 62_000, 510_000]);
    const out: Record<string, Record<string, unknown>> = {};
    for (const policy of ['AT_RECOVERY', 'FIXED_300', 'BACKOFF', 'BACKOFF_WAKE', 'BACKOFF_EVIDENCE'] as const) {
      const row: Record<string, unknown> = {};
      let t4Fails = 0;
      for (const spec of mixedSessions(16, 20).filter(x => x.kind === 'LIVE')) {
        const r = await simulate({ label: `B4 ${policy} ${spec.label}`, sessions: [spec], instances: 1, drainMs: 3_600_000, parkPolicy: policy });
        const m = metricsOf(r);
        const t4 = targets(m, LIMITS_LIVE)['T4 outstanding bounded, no upward trend (thirds and quarters)'];
        if (!t4.pass) t4Fails += 1;
        row[spec.label] = { t4: t4.pass, lagP50: m.knowledgeLagSec.p50, lagP95: m.knowledgeLagSec.p95, staleP50: m.staleTurnsAtReply.p50, staleP95: m.staleTurnsAtReply.p95, parks: m.recovery.parkedItems, drainSec: m.drainAfterLastTurnSec };
        expect([m.lost, m.neverTerminal, m.duplicateProviderCalls, m.duplicateKnowledgeWrites, m.orderViolations + m.terminalOrderViolations]).toEqual([0, 0, 0, 0, 0]);
      }
      row['T4 failures among the eight live baselines'] = t4Fails;
      out[policy] = row;
    }
    report('B4 park policy', out);
  });

  it('B4b. the recovery signal with several people (8 live users / 3 instances, 30 min): BACKOFF vs BACKOFF_WAKE (R3) vs BACKOFF_EVIDENCE (OC-B, shipped) - T4 / T7, wakes and probes (MODELLED)', async () => {
    const sessions = mixedSessions(16, 30).filter(x => x.kind === 'LIVE');
    const out: Record<string, Record<string, unknown>> = {};
    const lagP95: Record<string, number> = {};
    for (const policy of ['BACKOFF', 'BACKOFF_WAKE', 'BACKOFF_EVIDENCE'] as const) {
      const r = await simulate({ label: `B4b ${policy}`, sessions, instances: 3, drainMs: 3_600_000, parkPolicy: policy });
      const m = metricsOf(r);
      const t = targets(m, LIMITS_LIVE);
      lagP95[policy] = m.knowledgeLagSec.p95;
      out[policy] = {
        lagSec: { p50: m.knowledgeLagSec.p50, p95: m.knowledgeLagSec.p95 }, staleTurnsAtReply: { p50: m.staleTurnsAtReply.p50, p95: m.staleTurnsAtReply.p95 },
        perUserLagP95: m.perUser.map(u => [u.label, u.lagP95]), parks: m.recovery.parkedItems,
        recoverySignals: r.establishment.recoverySignals, recoveryWakes: r.establishment.recoveryWakes, failing: failing(t),
      };
      expect([m.lost, m.neverTerminal, m.duplicateProviderCalls, m.duplicateKnowledgeWrites, m.orderViolations + m.terminalOrderViolations]).toEqual([0, 0, 0, 0, 0]);
      // at most one wake per parked item (woken once in its life), never more signals than worker commits
      expect(r.establishment.recoveryWakes).toBeLessThanOrEqual(r.establishment.parks);
      if (policy === 'BACKOFF') expect([r.establishment.recoverySignals, r.establishment.recoveryWakes]).toEqual([0, 0]);
      else expect(r.establishment.recoveryWakes).toBeGreaterThanOrEqual(1);
    }
    report('B4b recovery signal', out);
    expect(lagP95.BACKOFF_WAKE).toBeLessThanOrEqual(lagP95.BACKOFF);
    expect(lagP95.BACKOFF_EVIDENCE).toBeLessThanOrEqual(lagP95.BACKOFF_WAKE);
  });

  it('B7. long multi-user runs (30 / 60 / 90 min, text and live mixed, multi-instance, 0225 backoff): stability, lag, exactly once (MODELLED)', async () => {
    const out: Record<string, unknown> = {};
    const growing = (third: readonly number[]) => third[2] > Math.max(third[0], third[1]) + 1;
    for (const [users, instances] of [[4, 2], [8, 3]] as const) {
      for (const minutes of [30, 60, 90]) {
        const r = await simulate({ label: `B7 ${users}u ${instances}i ${minutes}m`, sessions: mixedSessions(users, minutes), instances, drainMs: 60 * 60_000 });
        const m = metricsOf(r);
        out[`${users} users / ${instances} instances / ${minutes} min`] = {
          turns: m.turns, outstandingByThird: m.outstanding.byThird, max: m.outstanding.max, aggregate: growing(m.outstanding.byThird) ? 'GROWING' : 'stable', drainSec: m.drainAfterLastTurnSec,
          lagSec: { p50: m.knowledgeLagSec.p50, p95: m.knowledgeLagSec.p95 }, staleTurnsAtReply: { p50: m.staleTurnsAtReply.p50, p95: m.staleTurnsAtReply.p95 },
          perUserLagP95: m.perUser.map(u => [u.label, u.lagP95]), parks: m.recovery.parkedItems, userHoldReleases: m.recovery.userHoldReleases, reclaims: m.recovery.reclaims,
        };
        expect([m.lost, m.neverTerminal, m.duplicateProviderCalls, m.duplicateKnowledgeWrites, m.overlappingDispatches, m.orderViolations + m.terminalOrderViolations, m.maxConcurrentPerUser]).toEqual([0, 0, 0, 0, 0, 0, 1]);
      }
    }
    report('B7 long multi-user', out);
  }, 1_800_000);

  it('B. 1 / 2 / 4 / 8 / 16 users across 1 / 2 / 3 instances, text and live mixed (20 min): fairness, order, exactly once, capacity', async () => {
    const out: Record<string, unknown> = {};
    const minutes = 20;
    // Every user ALONE on one instance (the baseline): a single live user can itself build a transient backlog (serial
    // establishment worker, parks, paid failures), so a multi-user verdict is judged against the sum of the users' own
    // backlogs (interference) and each user's own lag (fairness), not only in absolute terms.
    const baseline = new Map<string, Metrics>();
    for (const spec of mixedSessions(16, minutes)) baseline.set(spec.label, metricsOf(await simulate({ label: `alone ${spec.label}`, sessions: [spec], instances: 1, drainMs: 900_000 })));
    report('B alone baselines', Object.fromEntries([...baseline].map(([label, m]) => [label, {
      turns: m.turns, lagP95: m.perUser[0].lagP95, lagMax: m.perUser[0].lagMax, outstandingByThird: m.outstanding.byThird, slopePer10Min: m.outstanding.slopePer10Min,
      establishmentLagP95: m.dist.establishmentLag.p95, computeMean: m.perUser[0].computeMean, parks: m.recovery.parkedItems, paidProviderFailures: m.recovery.paidProviderFailures, transient: m.recovery.transientEstablishmentFailures,
    }])));
    const growing = (third: readonly number[]) => third[2] > Math.max(third[0], third[1]) + 1;
    const rows: Array<{ key: string; users: number; instances: number; m: Metrics; verdict: string }> = [];
    const configs: Array<[number, number, number]> = [];
    for (const users of [1, 2, 4, 8, 16]) for (const instances of [1, 2, 3]) configs.push([users, instances, 4]);
    // Diagnostic (configuration only; POST_RESPONSE_CONCURRENCY is bounded 1..16): K = 8. The hold no longer depends on K
    // (POST_RESPONSE_HOLD_LIMIT, default 64); for 4 users on one instance K = 8 changes nothing - four lanes exist at K = 4.
    configs.push([4, 1, 8], [4, 2, 8], [8, 3, 8], [16, 3, 8]);
    for (const [users, instances, concurrency] of configs) {
      const sessions = mixedSessions(users, minutes);
      const r = await simulate({ label: `B ${users}u ${instances}i K${concurrency}`, sessions, instances, drainMs: 45 * 60_000, concurrency });
      const m = metricsOf(r);
      // Offered load against the execution slots (K per instance): the sum over users of their mean compute per turn divided
      // by their mean gap between turns (MODELLED from this run's own compute).
      const offered = Math.round(sessions.reduce((a, s, i) => { const gap = (s.plans[s.plans.length - 1].end - s.plans[0].end) / Math.max(1, s.plans.length - 1); return a + m.perUser[i].computeMean * 1_000 / gap; }, 0) / (concurrency * instances) * 100) / 100;
      const ownSum = [0, 1, 2].map(i => sessions.reduce((a, s) => a + baseline.get(s.label)!.outstanding.byThird[i], 0));
      const excess = m.outstanding.byThird.map((v, i) => Math.round((v - ownSum[i]) * 100) / 100);
      const vsAlone = m.perUser.map(u => ({ label: u.label, kind: u.kind, lagP95: u.lagP95, aloneP95: baseline.get(u.label)!.perUser[0].lagP95, inflationSec: Math.round((u.lagP95 - baseline.get(u.label)!.perUser[0].lagP95) * 10) / 10 }));
      const textOk = vsAlone.filter(u => u.kind === 'TEXT').every(u => u.inflationSec <= 14);
      const liveOk = vsAlone.filter(u => u.kind === 'LIVE').every(u => u.inflationSec <= 14);
      const verdict = `aggregate ${growing(m.outstanding.byThird) ? 'GROWING' : 'stable'} / interference ${growing(excess) ? 'GROWING' : 'none'} / text ${textOk ? 'fair' : 'INFLATED'} / live ${liveOk ? 'fair' : 'INFLATED'}`;
      const key = `${users} users / ${instances} instance(s) / K=${concurrency}`;
      rows.push({ key, users, instances, m, verdict });
      const worst = [...vsAlone].sort((a, b) => b.inflationSec - a.inflationSec)[0];
      out[key] = {
        offeredLoadPerSlot: offered, turns: m.turns, lost: m.lost, neverTerminal: m.neverTerminal, dupProvider: m.duplicateProviderCalls, dupWrites: m.duplicateKnowledgeWrites, overlaps: m.overlappingDispatches,
        orderViolations: m.orderViolations + m.terminalOrderViolations, maxConcurrentPerUser: m.maxConcurrentPerUser, outstanding: m.outstanding, ownBacklogSumByThird: ownSum.map(v => Math.round(v * 100) / 100), excessByThird: excess,
        drainSec: m.drainAfterLastTurnSec, lagSec: m.knowledgeLagSec, staleTurnsAtReply: m.staleTurnsAtReply,
        worstInflation: worst, textInflationMaxSec: Math.max(...vsAlone.filter(u => u.kind === 'TEXT').map(u => u.inflationSec), 0), liveInflationMaxSec: Math.max(...vsAlone.filter(u => u.kind === 'LIVE').map(u => u.inflationSec), 0),
        queueWait: m.dist.queueWait, queueWaitExcludingReadiness: m.dist.queueWaitExcludingReadiness, readinessPredecessor: m.dist.readinessWaitPredecessor, readinessOvershoot: m.dist.readinessOvershoot, compute: m.dist.compute,
        recovery: { valveReleases: m.recovery.valveReleases, userHoldReleases: m.recovery.userHoldReleases, laneDonePublished: m.recovery.laneDonePublished, reclaims: m.recovery.reclaims, notReadyChecks: m.recovery.notReadyChecks, permitWaits: m.recovery.permitWaits, deferredByPermit: m.recovery.deferredByPermit },
        verdict,
      };
    }
    report('B multi-user', out);
    for (const { users, instances, m } of rows) {
      // Always (any load): nothing lost, nothing duplicated, per-user order across instances, one execution per user at a time,
      // and no user starved (every user's every turn reached a terminal - lost / neverTerminal - with a measured lag).
      expect([users, instances, m.lost, m.neverTerminal, m.duplicateProviderCalls, m.duplicateKnowledgeWrites, m.overlappingDispatches, m.orderViolations, m.terminalOrderViolations, m.maxConcurrentPerUser])
        .toEqual([users, instances, 0, 0, 0, 0, 0, 0, 0, 1]);
      expect(m.perUser.every(u => u.lagP95 > 0)).toBe(true);
    }
    // Stability, interference and fairness (T4 + T8): the verdict of EVERY configuration is PINNED - passes and failures alike -
    // so a regression and a fix both fail this spec and force a re-anchoring. Re-anchored after the defect 1 / 2 fixes (and the
    // FIFO correction of the fake reader); the remaining failures are reported to the Product Owner, never presented as passes.
    const verdicts = Object.fromEntries(rows.map(r => [r.key, r.verdict]));
    report('B verdicts', verdicts);
    expect(verdicts).toEqual(B_PINNED_VERDICTS);
  });

  it('B. death, stall and reclaim across instances (4 users mixed, 20 min): fencing, no ACK by a lost owner, order, exactly once', async () => {
    const out: Record<string, unknown> = {};
    const cases: Array<[string, number, Fault[]]> = [
      ['2 instances, instance 1 stalls 90 s at 5 min', 2, [{ atMs: 300_000, instance: 1, kind: 'stall', forMs: 90_000 }]],
      ['2 instances, instance 1 killed at 5 min', 2, [{ atMs: 300_000, instance: 1, kind: 'die' }]],
      ['3 instances, instance 2 killed at 5 min and instance 3 stalls 60 s at 10 min', 3, [{ atMs: 300_000, instance: 2, kind: 'die' }, { atMs: 600_000, instance: 3, kind: 'stall', forMs: 60_000 }]],
    ];
    for (const [name, instances, faults] of cases) {
      const r = await simulate({ label: name, sessions: mixedSessions(4, 20, 700), instances, drainMs: 45 * 60_000, faults });
      const m = metricsOf(r);
      out[name] = { ...summary(m), inFlightAtFaults: r.inFlightAtFaults, maxConcurrentPerUser: m.maxConcurrentPerUser, recovery: m.recovery };
      report(`B fault: ${name}`, out[name]);
      // Losses: only turns whose provider effect was CLAIMED by the stalled / killed owner (fenced as EFFECT_RECOVERY) - at most
      // the dispatches that owner had in flight at the fault (up to POST_RESPONSE_CONCURRENCY); everything else completes;
      // nothing runs twice; order holds; the lost owner's ACK is refused.
      expect(m.lost).toBe(m.fencedFaultQuarantines);
      expect(m.fencedFaultQuarantines).toBeLessThanOrEqual(r.inFlightAtFaults);
      expect(m.neverTerminal).toBe(0);
      expect(m.unacked).toBe(0);
      expect(m.duplicateProviderCalls).toBe(0);
      expect(m.duplicateKnowledgeWrites).toBe(0);
      expect(m.orderViolations + m.terminalOrderViolations).toBe(0);
      expect(m.recovery.doubleAcks).toBe(0);
      expect(m.recovery.reclaims).toBeGreaterThanOrEqual(1);
      if (faults.some(f => f.kind === 'stall')) expect(m.recovery.ackRefused + m.recovery.ownershipLost).toBeGreaterThanOrEqual(1);
    }
    report('B faults', out);
  });

  // ------------------------------------------------------------------------------------------- DEFECTS 1 and 2 (fixed)
  // Found by this measurement as OPEN DEFECTS (it.failing), fixed in the consumer: defect 1 by POST_RESPONSE_HOLD_LIMIT (64)
  // and POST_RESPONSE_USER_HOLD_LIMIT (4) in place of the shared 2 x K hold; defect 2 by the lane-done pub/sub hand-off
  // (POST_RESPONSE_LANE_DONE_CHANNEL). The targets are UNCHANGED; each test still holds the defect's own assertion.
  it('B2. hold limit x per-user share sweep (20 min, text and live mixed): the values are derived, not assumed (MODELLED)', async () => {
    const minutes = 20;
    const baseline = new Map<string, Metrics>();
    for (const spec of mixedSessions(16, minutes)) baseline.set(spec.label, metricsOf(await simulate({ label: `alone ${spec.label}`, sessions: [spec], instances: 1, drainMs: 900_000 })));
    // The configurations where the hold or the share can matter: below capacity with several users per instance (4u/1i, 8u/2i),
    // near capacity (16u/3i, offered about 0.9 of the slots), and over capacity (8u/1i, offered about 1.34; 16u/2i behaves the same
    // and was measured once for the report, then left out to keep this spec's run time bounded).
    const configs: Array<[number, number]> = [[4, 1], [8, 2], [16, 3], [8, 1]];
    const holds = [16, 32, 64, 128];
    const shares = [2, 4, 8];
    const out: Record<string, Record<string, unknown>> = {};
    const integrity: Array<unknown[]> = [];
    for (const [users, instances] of configs) {
      const sessions = mixedSessions(users, minutes);
      const row: Record<string, unknown> = {};
      for (const holdLimit of holds) for (const userHoldLimit of shares) {
        const r = await simulate({ label: `B2 ${users}u ${instances}i hold ${holdLimit} share ${userHoldLimit}`, sessions, instances, drainMs: 45 * 60_000, holdLimit, userHoldLimit });
        const m = metricsOf(r);
        const infl = m.perUser.map(u => ({ kind: u.kind, d: Math.round((u.lagP95 - baseline.get(u.label)!.perUser[0].lagP95) * 10) / 10 }));
        const w = waitProfile(r);
        row[`hold ${holdLimit} / share ${userHoldLimit}`] = {
          textInflMax: Math.max(0, ...infl.filter(x => x.kind === 'TEXT').map(x => x.d)), liveInflMax: Math.max(0, ...infl.filter(x => x.kind === 'LIVE').map(x => x.d)),
          lagP50: m.knowledgeLagSec.p50, lagP95: m.knowledgeLagSec.p95, outstandingByThird: m.outstanding.byThird, drainSec: m.drainAfterLastTurnSec,
          userHoldReleases: m.recovery.userHoldReleases, valve: m.recovery.valveReleases, reclaims: m.recovery.reclaims, releasedWaitSecPerTurn: w.buckets.released, capacityWaitSecPerTurn: w.buckets.capacity,
        };
        integrity.push([users, instances, holdLimit, userHoldLimit, m.lost, m.neverTerminal, m.duplicateProviderCalls, m.duplicateKnowledgeWrites, m.overlappingDispatches, m.orderViolations + m.terminalOrderViolations, m.maxConcurrentPerUser]);
      }
      out[`${users} users / ${instances} instance(s) / K=4`] = row;
    }
    report('B2 sweep', out);
    // Any value, any load: nothing lost or duplicated, per-user order, one execution per user at a time.
    for (const x of integrity) expect(x.slice(4)).toEqual([0, 0, 0, 0, 0, 0, 1]);
    // Below capacity the share is enforced only when the hold is full, so the hold limit is the only value that matters: it must
    // exceed the peak outstanding entries of one instance (21 at 4u/1i, 38 over two instances at 8u/2i - MODELLED). A hold of 16
    // is below that and sends entries back to the 30 s reclaim; every hold of 32 or more sends none, whatever the share. The
    // shipped 64 keeps a 2x margin over the smallest sufficient value (an entry id costs bytes, a release costs 30 s).
    const releases = (key: string, v: string) => (out[key][v] as { userHoldReleases: number }).userHoldReleases;
    for (const key of ['4 users / 1 instance(s) / K=4', '8 users / 2 instance(s) / K=4']) {
      for (const h of [32, 64, 128]) for (const sh of shares) expect([key, h, sh, releases(key, `hold ${h} / share ${sh}`)]).toEqual([key, h, sh, 0]);
      expect(releases(key, 'hold 16 / share 4')).toBeGreaterThan(0);
    }
    // Near and over capacity no value is fair: the share only moves the inflation between text and live users (a small share
    // favours text through releases), so the residual there is CAPACITY (offered load per slot), answered by K or instances.
    const fair = (x: { textInflMax: number; liveInflMax: number }) => x.textInflMax <= 14 && x.liveInflMax <= 14;
    for (const key of ['16 users / 3 instance(s) / K=4', '8 users / 1 instance(s) / K=4']) {
      for (const [v, x] of Object.entries(out[key])) expect([key, v, fair(x as { textInflMax: number; liveInflMax: number })]).toEqual([key, v, false]);
    }
  }, 1_800_000);

  it('DEFECT 1 (one instance, K = 4; was: hold 2 x K shared across users): 4 users mixed - a text user must not wait more than one execution (14 s) longer than when alone', async () => {
    // Twice: with the shipped hold (POST_RESPONSE_HOLD_LIMIT 64, which alone no longer fills at 4 users) and with the OLD hold
    // size (8 = 2 x K, the bound's minimum), where only POST_RESPONSE_USER_HOLD_LIMIT keeps one user's backlog from blocking another.
    const sessions = mixedSessions(4, 20);
    const text = sessions.filter(x => x.kind === 'TEXT');
    const inflationAt = async (holdLimit: string | undefined): Promise<number> => {
      if (holdLimit === undefined) delete process.env.POST_RESPONSE_HOLD_LIMIT; else process.env.POST_RESPONSE_HOLD_LIMIT = holdLimit;
      try {
        const alone = new Map<string, number>();
        for (const spec of text) alone.set(spec.label, metricsOf(await simulate({ label: `alone ${spec.label}`, sessions: [spec], instances: 1, drainMs: 900_000 })).perUser[0].lagP95);
        const m = metricsOf(await simulate({ label: 'defect 1', sessions, instances: 1, drainMs: 45 * 60_000 }));
        const inflation = Math.max(...m.perUser.filter(x => x.kind === 'TEXT').map(u => u.lagP95 - alone.get(u.label)!));
        report(`DEFECT 1 (hold limit ${holdLimit ?? 'default 64'})`, { textInflationMaxSec: Math.round(inflation * 10) / 10, limitSec: 14, valveReleases: m.recovery.valveReleases, userHoldReleases: m.recovery.userHoldReleases, reclaims: m.recovery.reclaims, outstandingByThird: m.outstanding.byThird });
        return inflation;
      } finally {
        delete process.env.POST_RESPONSE_HOLD_LIMIT;
      }
    };
    expect([await inflationAt(undefined), await inflationAt('8')].every(inflation => inflation <= 14)).toBe(true);
  });
  it('DEFECT 2 (multi-instance, K = 4; was: slow cross-instance predecessor hand-off): 4 users mixed on 2 instances (about 0.33 of the slots) - no entry may be released into the 30 s reclaim window', async () => {
    const r = await simulate({ label: 'defect 2', sessions: mixedSessions(4, 20), instances: 2, drainMs: 45 * 60_000 });
    const m = metricsOf(r);
    const dispatchesByInstance = r.turns.flatMap(turn => turn.dispatches.map(d => d.instance)).reduce<Record<string, number>>((a, i) => ({ ...a, [i]: (a[i] ?? 0) + 1 }), {});
    // The defect's own symptom as well (the measurement report: 2-3 instances were SLOWER than one for the same 4 users, lag
    // p95 201 / 192 s vs 155 s): a second instance must not cost more than one execution (14 s) of knowledge lag.
    const one = metricsOf(await simulate({ label: 'defect 2 (one instance)', sessions: mixedSessions(4, 20), instances: 1, drainMs: 45 * 60_000 }));
    const lagCostSec = Math.round((m.knowledgeLagSec.p95 - one.knowledgeLagSec.p95) * 10) / 10;
    report('DEFECT 2', { dispatchesByInstance, valveReleases: m.recovery.valveReleases, userHoldReleases: m.recovery.userHoldReleases, laneDonePublished: m.recovery.laneDonePublished, reclaims: m.recovery.reclaims, readinessPredecessor: m.dist.readinessWaitPredecessor, lagSec: m.knowledgeLagSec, oneInstanceLagP95Sec: one.knowledgeLagSec.p95, secondInstanceLagCostSec: lagCostSec, outstandingByThird: m.outstanding.byThird, limit: 0 });
    expect([m.recovery.valveReleases, lagCostSec <= 14]).toEqual([0, true]);
  });

  // ------------------------------------------------------------------------------------------------- M2 evaluation
  it('M2: modelled gain on lag and knowledge availability (live call and text, 30 / 60 / 90 min)', async () => {
    const out: Record<string, unknown> = {};
    for (const kind of ['LIVE', 'TEXT'] as const) for (const minutes of PROFILES) {
      const spec = sessionPlan(`${kind}-${minutes}`, kind, minutes * 60_000, kind === 'TEXT' ? 7 : 11);
      const modes: M2Mode[] = kind === 'LIVE' && minutes === 90 ? ['NONE', 'BRAIN', 'BRANCHES', 'BOTH'] : ['NONE', 'BOTH'];
      const row: Record<string, unknown> = {};
      for (const m2 of modes) {
        idCounter = 0;
        const m = metricsOf(await simulate({ label: `${spec.label} M2=${m2}`, sessions: [spec], instances: 1, drainMs: 900_000, m2 }));
        row[m2] = { computeP50: m.dist.compute.p50, computeMean: m.perUser[0].computeMean, lagP50: m.knowledgeLagSec.p50, lagP95: m.knowledgeLagSec.p95, lagMax: m.knowledgeLagSec.max, staleP50: m.staleTurnsAtReply.p50, staleP95: m.staleTurnsAtReply.p95, staleMax: m.staleTurnsAtReply.max, outstandingMax: m.outstanding.max, byThird: m.outstanding.byThird, drainSec: m.drainExcludingCeilingSec, lost: m.lost };
        expect(m.lost).toBe(0);
        // Position-independence: the M2=NONE run reproduces the A run of the same profile exactly (when A ran in this process).
        const a = results.get(`A ${kind} ${minutes}`);
        if (m2 === 'NONE' && a) expect([m.knowledgeLagSec, m.staleTurnsAtReply, m.outcomes]).toEqual([a.knowledgeLagSec, a.staleTurnsAtReply, a.outcomes]);
      }
      out[`${kind} ${minutes} min`] = row;
    }
    report('M2 gain', out);
  });

  // ------------------------------------------------------------------------------------------------- negative controls
  it('NEGATIVE CONTROL (model): the v1 Same-SP sequence refusal re-introduced makes the live-call targets fail', async () => {
    const spec = sessionPlan('LIVE-30', 'LIVE', 30 * 60_000, 11);
    const m = metricsOf(await simulate({ label: 'NC v1 Same-SP', sessions: [spec], instances: 1, drainMs: 900_000, commitRule: 'SAME_SP_SEQUENCE' }));
    const t = targets(m, LIMITS_LIVE);
    report('NC v1 Same-SP sequence refusal (30-min live call)', { ...summary(m), recovery: m.recovery, failing: failing(t) });
    expect(m.recovery.staleFromPostResponse).toBeGreaterThan(0);
    expect(allPass(t)).toBe(false);
  });

  it('NEGATIVE CONTROL (model): the readiness predecessor rule removed breaks per-user order across instances', async () => {
    const m = metricsOf(await simulate({ label: 'NC no predecessor', sessions: mixedSessions(4, 20, 900), instances: 3, drainMs: 45 * 60_000, noPredecessorRule: true }));
    const t = targets(m, LIMITS_LIVE);
    report('NC readiness without the predecessor rule (4 users, 3 instances)', { ...summary(m), maxConcurrentPerUser: m.maxConcurrentPerUser, failing: failing(t) });
    expect(t['T3 per-user order = turn order (start and terminal)'].pass).toBe(false);
  });

  it('C. distributions and before / after summary (from the A runs)', () => {
    const table: Record<string, unknown> = {};
    for (const [key, m] of results) table[key] = { ...m.dist, staleTurnsAtReply: m.staleTurnsAtReply, recovery: m.recovery };
    report('C distributions', table);
    expect(results.size).toBe(6);
  });
});
