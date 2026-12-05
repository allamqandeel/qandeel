// CTKL-01 §8 follow-up (Product Owner, 2026-12-05): "verify that the increased post-response hypothesis generation timeout
// does not cause analytical backlog or knowledge loss during consecutive live turns."
//
// This proof drives consecutive ConversationTurnCompleted deliveries through the REAL consumer loop
// (PostResponseIntelligenceConsumerService.run/cycle), the REAL dispatcher (every stage, the provider budget, the claims)
// and the REAL post-response background gate (DatabasePostResponseBackgroundGate - since the CTKL-01 Analysis Execution
// Architecture, Product Owner decision of 2026-12-05, the shared permit only) and the REAL session write lease guard
// (session-write-lease.ts) around the seven clock-advancing writes. Everything below them is an in-memory model on jest's
// fake clock - no network, no provider, no real sleeping:
//   - Redis Streams consumer group: XREADGROUP '>' COUNT n (the consumer asks for 1 since CTKL-01 F-7; default 10) BLOCK 1000
//     and XAUTOCLAIM min-idle 30 000 COUNT 1 (was 10 before F-7), exactly the calls redis-post-response-consumer.ts makes
//     (pinned by a source check below), with the pending-entries list (PEL),
//     delivery time and owner per entry;
//   - the execution ledger with the 0022 semantics: one execution per source turn, acquire = insert-or-return (+1 attempt
//     when RUNNING under another id), claim only while RUNNING and only once, completion only while RUNNING and CLAIMED,
//     finish only while RUNNING;
//   - the session semantic lease of 0191, taken by post-response only as the SHORT write lease of 0220 (15 s, BUSY reserves
//     the next turn for 10 s; NOT_REQUIRED for a text session), right before each clock-advancing write and released after;
//   - the readiness read of 0220 (server_post_response_readiness_v1): the frontier is always established here; the
//     pending predecessor is the earliest earlier completed turn of the user whose execution is absent or RUNNING;
//   - every provider stage as "answers after its latency, or throws TIMEOUT at its configured timeout" - the candidate
//     generator throws exactly like BrainHypothesisCandidateGenerator, so the dispatcher's own catch decides the outcome.
// Each database round trip costs DB_MS of fake time.
//
// CTKL-01 F-7 (Product Owner approval, 2026-12-05): the Redis model also carries the fenced ownership the corrected adapter
// gives the consumer - `touch` refreshes an entry's idle time and `ack` acknowledges it ONLY while the PEL names that
// consumer as the owner - and an instance can be STALLED (every Redis, ledger, lease and provider step it would take waits
// until the stall ends, heartbeat included) or KILLED (none of them ever completes again).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PostResponseIntelligenceConsumerService } from './post-response-intelligence-consumer.service';
import { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import { PostResponseProviderBudgetService } from './post-response-provider-budget.service';
import type { IntelligenceEffectState, PostResponseRedisConsumer, RedisRuntimeEventEntry } from './post-response-intelligence.types';
import { DatabasePostResponseBackgroundGate } from '../live-analysis/post-response-background-gate';
import { withSessionWriteLease } from '../live-analysis/session-write-lease';
import { UNGATED_BACKGROUND_PERMITS } from '../live-analysis/background-permits';
import { DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS } from '../hypothesis/hypothesis-candidate-generator-provider.config';
import { DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS } from '../hypothesis/hypothesis-intent-extraction-provider.config';
import { DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS } from '../hypothesis/hypothesis-evidence-association-provider.config';
import { DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS } from '../personal-understanding/personal-understanding-capture-provider.config';

const XAUTOCLAIM_MIN_IDLE_MS = 30_000; // redis-post-response-consumer.ts reclaim()
const STREAM_COUNT = 10; // XREADGROUP default COUNT of RedisPostResponseConsumer.read()
const RECLAIM_COUNT = 1; // CTKL-01 F-7: XAUTOCLAIM COUNT of RedisPostResponseConsumer.reclaim()
const READ_BLOCK_MS = 1_000; // XREADGROUP BLOCK
const SESSION_LEASE_MS = 120_000; // 0191 call_analysis_policy_v1().item_lease_seconds
const RESERVATION_MS = 10_000; // 0191 call_analysis_policy_v1().reservation_seconds
const WRITE_LEASE_MS = 15_000; // 0220 write_lease_seconds (CTKL-01 AEA)
const DB_MS = 50;
const USER = randomUUID();
const SESSION = randomUUID();

type Stage = 'UNDERSTANDING' | 'ASSOCIATION' | 'INTENT' | 'CANDIDATE';
interface Scenario {
  readonly instances: number;
  readonly liveCall: boolean;
  readonly turns: number;
  readonly intervalMs: number;
  readonly candidateTimeoutMs: number;
  /** Provider latency per stage, cycled over turns. A latency above the stage's timeout ends at the timeout as TIMEOUT. */
  readonly latency: Record<Stage, readonly number[]>;
  readonly horizonMs: number;
  /** CTKL-01 F-7: an instance (1-based) stalls for `forMs`, or dies, at `atMs`. */
  readonly events?: ReadonlyArray<{ readonly atMs: number; readonly instance: number; readonly kind: 'stall' | 'die'; readonly forMs?: number }>;
}
/** CTKL-01 F-7: what an instance's process can still do. */
interface InstanceControl { frozenUntil: number; dead: boolean }
interface TurnRecord { readonly turnId: string; readonly entryId: string; readonly publishedAt: number; ackedAt?: number; deliveries: number }

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
class ProviderTimeout extends Error { readonly code = 'TIMEOUT'; }
async function provider(latencyMs: number, timeoutMs: number): Promise<void> {
  await sleep(Math.min(latencyMs, timeoutMs));
  if (latencyMs > timeoutMs) throw new ProviderTimeout('TIMEOUT');
}

const holdFor = (control: InstanceControl) => async (): Promise<void> => {
  if (control.dead) await new Promise<never>(() => undefined);
  while (Date.now() < control.frozenUntil) await sleep(control.frozenUntil - Date.now());
  if (control.dead) await new Promise<never>(() => undefined);
};

/** One Redis stream + one consumer group, with the PEL semantics the post-response consumer relies on. */
class FakeStream {
  readonly turns: TurnRecord[] = [];
  private readonly byEntry = new Map<string, TurnRecord>();
  private next = 0;
  private readonly pel = new Map<string, { owner: string; deliveredAt: number }>();
  private readonly waiters = new Set<() => void>();
  readonly stats = { maxOutstanding: 0, maxIdleAtAckMs: 0, reclaims: 0, reclaimedWhileInFlight: 0, ackRefused: 0, touchRefused: 0 };
  constructor(private readonly inFlight: (turnId: string) => boolean) {}
  publish(turnId: string, envelope: string): void {
    const entryId = `${this.turns.length + 1}-0`;
    const record: TurnRecord = { turnId, entryId, publishedAt: Date.now(), deliveries: 0 };
    this.turns.push(record); this.byEntry.set(entryId, record); this.envelopes.set(entryId, envelope);
    this.sampleOutstanding();
    for (const wake of [...this.waiters]) wake();
  }
  private readonly envelopes = new Map<string, string>();
  outstanding(): number { return this.turns.filter(turn => turn.ackedAt === undefined).length; }
  pending(): number { return this.pel.size; }
  undelivered(): number { return this.turns.length - this.next; }
  private sampleOutstanding(): void { this.stats.maxOutstanding = Math.max(this.stats.maxOutstanding, this.outstanding()); }
  consumer(name: string, control: InstanceControl = { frozenUntil: 0, dead: false }): PostResponseRedisConsumer {
    const hold = holdFor(control);
    let open = false;
    const closers = new Set<() => void>();
    const take = (count: number): RedisRuntimeEventEntry[] => {
      const batch: RedisRuntimeEventEntry[] = [];
      while (this.next < this.turns.length && batch.length < count) {
        const record = this.turns[this.next++];
        this.pel.set(record.entryId, { owner: name, deliveredAt: Date.now() }); record.deliveries++;
        batch.push({ id: record.entryId, envelope: this.envelopes.get(record.entryId)! });
      }
      return batch;
    };
    const adapter = {
      enabled: true,
      connect: async () => { await hold(); open = true; },
      read: async (count: number = STREAM_COUNT) => {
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
          this.pel.set(entryId, { owner: name, deliveredAt: Date.now() }); record.deliveries++;
          claimed.push({ id: entryId, envelope: this.envelopes.get(entryId)! });
        }
        return claimed;
      },
      // CTKL-01 F-7: the atomic owner-checked XCLAIM ... JUSTID (resets the idle time, keeps the owner).
      touch: async (entryId: string) => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const entry = this.pel.get(entryId);
        if (entry?.owner !== name) { this.stats.touchRefused++; return false; }
        entry.deliveredAt = Date.now();
        return true;
      },
      // CTKL-01 F-7: the atomic owner-checked XACK.
      ack: async (entryId: string) => {
        await hold();
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const entry = this.pel.get(entryId);
        if (entry?.owner !== name) { this.stats.ackRefused++; return false; }
        this.stats.maxIdleAtAckMs = Math.max(this.stats.maxIdleAtAckMs, Date.now() - entry.deliveredAt); this.pel.delete(entryId);
        const record = this.byEntry.get(entryId)!;
        if (record.ackedAt === undefined) record.ackedAt = Date.now();
        this.sampleOutstanding();
        return true;
      },
      close: async () => { await hold(); open = false; for (const close of [...closers]) close(); },
    };
    // Cast through unknown only so the negative control (the pre-F-7 interface, ack(): Promise<void>) still compiles.
    return adapter as unknown as PostResponseRedisConsumer;
  }
}

interface Execution { id: string; turnId: string; state: 'RUNNING' | 'COMPLETED' | 'SKIPPED' | 'QUARANTINED' | 'FAILED'; attempt_count: number; outcome?: string; stage?: string; effects: Map<string, IntelligenceEffectState> }

/** The 0022 execution ledger (and the typed completions after it), in memory. */
class FakeLedger {
  readonly byTurn = new Map<string, Execution>();
  private readonly byId = new Map<string, Execution>();
  private async rpc<T>(work: () => T): Promise<T> { await sleep(DB_MS); return work(); }
  /** CTKL-01 AEA: a clock-advancing write - through the REAL guard, recorded by `onWrite` (inside the guard). */
  constructor(private readonly onWrite: (name: string) => void = () => undefined) {}
  private write<T>(name: string, work: () => T): Promise<T> { return withSessionWriteLease(() => this.rpc(() => { this.onWrite(name); return work(); })); }
  private running(id: string): Execution | undefined { const execution = this.byId.get(id); return execution?.state === 'RUNNING' ? execution : undefined; }
  private complete(id: string, key: string, code: string, payload: unknown = null, reference: string | null = null): boolean {
    const execution = this.running(id); const effect = execution?.effects.get(key);
    if (!execution || effect?.state !== 'CLAIMED') return false;
    execution.effects.set(key, { effect_key: key, state: 'COMPLETED', result_code: code, result_reference: reference, result_payload: payload } as never);
    return true;
  }
  private insertCompleted(id: string, key: string, code: string): boolean {
    const execution = this.running(id); if (!execution || execution.effects.has(key)) return false;
    execution.effects.set(key, { effect_key: key, state: 'COMPLETED', result_code: code, result_reference: null, result_payload: null } as never);
    return true;
  }
  readonly repository = {
    acquire: (input: { id: string; eventId: string; userId: string; sessionId: string; sourceTurnId: string; processingPath: 'FAST' | 'DEEP' | null; safetyDisposition: string | null }) => this.rpc(() => {
      let execution = this.byTurn.get(input.sourceTurnId);
      if (!execution) { execution = { id: input.id, turnId: input.sourceTurnId, state: 'RUNNING', attempt_count: 1, effects: new Map() }; this.byTurn.set(input.sourceTurnId, execution); this.byId.set(input.id, execution); }
      else if (execution.state === 'RUNNING' && execution.id !== input.id) execution.attempt_count = Math.min(execution.attempt_count + 1, 5);
      return { id: execution.id, event_id: input.eventId, user_id: input.userId, session_id: input.sessionId, source_turn_id: input.sourceTurnId, event_version: '2.0', processing_path: input.processingPath, safety_disposition: input.safetyDisposition, state: execution.state, attempt_count: execution.attempt_count };
    }),
    effects: (id: string) => this.rpc(() => [...(this.byId.get(id)?.effects.values() ?? [])].sort((a, b) => a.effect_key.localeCompare(b.effect_key))),
    claim: (id: string, key: string) => this.rpc(() => {
      const execution = this.running(id); if (!execution || execution.effects.has(key)) return false;
      execution.effects.set(key, { effect_key: key, state: 'CLAIMED', result_code: null, result_reference: null, result_payload: null } as never); return true;
    }),
    completeMemory: (id: string, result: { decision: string; evidenceId?: string }) => this.rpc(() => result.decision === 'SKIP' ? this.complete(id, 'MEMORY_WRITE', 'NO_FRESH_EVIDENCE') : this.complete(id, 'MEMORY_WRITE', 'FRESH_EVIDENCE_CREATED', null, result.evidenceId ?? null)),
    completeUnderstandingCapture: (id: string) => this.write('complete_post_response_personal_capture_v4', () => this.complete(id, 'UNDERSTANDING_CAPTURE_PROVIDER', 'NO_UNDERSTANDING_RECORDED') ? 'COMPLETED' : 'NO_OP'),
    completeAssociation: (id: string, result: { code: string }) => this.rpc(() => this.complete(id, 'ASSOCIATION_PROVIDER', result.code)),
    completeIntent: (id: string, result: { status: string; intent?: unknown }) => this.rpc(() => this.complete(id, 'INTENT_PROVIDER', result.status === 'AUTHORIZED' ? 'INTENT_AUTHORIZED' : 'INTENT_NOT_AUTHORIZED', result.intent ?? null)),
    buildSubjectGroundingUniverse: (id: string) => this.rpc(() => ({ status: 'ESTABLISHED', universe: { executionId: id, frontierSp: null, entries: [] } })),
    completeCandidateProvider: (id: string, plan: { code: string }) => this.rpc(() => this.complete(id, 'CANDIDATE_PROVIDER', plan.code)),
    persistHypothesisGeneration: (id: string) => this.write('persist_post_response_hypothesis_generation_v1', () => this.complete(id, 'HYPOTHESIS_PERSISTENCE', 'HYPOTHESES_PERSISTED', [])),
    executeHypothesisUpdateBatch: () => this.write('execute_post_response_hypothesis_update_batch_v1', () => false),
    executeConfidenceBatch: (id: string) => this.write('execute_post_response_confidence_batch_v1', () => this.insertCompleted(id, 'CONFIDENCE_BATCH', 'NO_CONFIDENCE_TARGETS') ? 'COMPLETED' : 'NO_OP'),
    completeHimBrainContextMaterialization: (id: string) => this.rpc(() => this.insertCompleted(id, 'HIM_BRAIN_CONTEXT_MATERIALIZATION', 'NO_HIM_BRAIN_CONTEXT') ? 'COMPLETED' : 'NO_OP'),
    syncInformationGaps: () => this.write('sync_post_response_information_gaps_v1', () => ({ status: 'NO_INFORMATION_GAPS', gaps: [] })),
    finish: (id: string, state: Execution['state'], outcome: string, stage: string) => this.rpc(() => {
      const execution = this.running(id); if (!execution) return false;
      execution.state = state; execution.outcome = outcome; execution.stage = stage; return true;
    }),
  };
}

/** CTKL-01 F-7: every call of a stalled instance waits for the stall; a killed instance's calls never complete. */
function heldBy<T extends object>(target: T, hold: () => Promise<void>): T {
  return new Proxy(target, { get: (object, key) => {
    const value = (object as Record<PropertyKey, unknown>)[key];
    return typeof value === 'function' ? async (...args: unknown[]) => { await hold(); return (value as (...a: unknown[]) => unknown).apply(object, args); } : value;
  } });
}

/** The 0191 session semantic lease as post-response now takes it: the 0220 SHORT write lease (the service-role RPC surface the
 * real session write lease guard calls). `held()`: a post-response holder holds it right now. `calls`: every RPC name. */
function sessionLeaseApi(liveCall: boolean) {
  let lease: { holder: string | null; until: number; reservedBy: string | null; reservedUntil: number } = { holder: null, until: 0, reservedBy: null, reservedUntil: 0 };
  const calls: string[] = [];
  return {
    calls,
    held: () => lease.holder !== null && lease.until > Date.now(),
    rpc: async <T>(name: string, params: Record<string, unknown>): Promise<T> => {
      calls.push(name);
      await sleep(DB_MS);
      const now = Date.now(); const holder = params.p_holder as string;
      if (name === 'server_acquire_session_semantic_write_lease_v1') {
        if (!liveCall) return [{ outcome: 'NOT_REQUIRED' }] as T;
        const free = lease.holder === null || lease.until <= now || lease.holder === holder;
        const reservedForOther = lease.reservedUntil > now && lease.reservedBy !== holder;
        if (free && !reservedForOther) {
          const clearReservation = lease.reservedBy === holder || lease.reservedUntil <= now;
          lease = { holder, until: now + WRITE_LEASE_MS, reservedBy: clearReservation ? null : lease.reservedBy, reservedUntil: clearReservation ? 0 : lease.reservedUntil };
          return [{ outcome: 'ACQUIRED' }] as T;
        }
        if (lease.reservedBy === null || lease.reservedUntil <= now || lease.reservedBy === holder) lease = { ...lease, reservedBy: holder, reservedUntil: now + RESERVATION_MS };
        return [{ outcome: 'BUSY' }] as T;
      }
      if (name === 'server_release_session_semantic_lease_v1') {
        if (lease.holder === holder) lease = { ...lease, holder: null, until: 0 };
        if (lease.reservedBy === holder) lease = { ...lease, reservedBy: null, reservedUntil: 0 };
        return [{ outcome: 'RELEASED' }] as T;
      }
      throw new Error(`unexpected rpc ${name}`);
    },
  };
}

const envelope = (turnId: string) => JSON.stringify({
  event_id: randomUUID(), event_type: 'ConversationTurnCompleted', event_version: '2.0', occurred_at: new Date().toISOString(), producer: 'conversation-service',
  subject_user_id: USER, subject_session_id: SESSION, subject_turn_id: turnId, correlation_id: null, causation_id: null, classification: 'SENSITIVE',
  schema_ref: 'qandeel.runtime.conversation-turn-completed.v2',
  payload: { user_id: USER, session_id: SESSION, source_turn_id: turnId, terminal_status: 'COMPLETED', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT', orchestration_id: null, safety_disposition: 'ALLOW' },
  contains_content: false, retention_class: 'OPERATIONAL_EVENT_V1',
});

interface Result {
  readonly scenario: string;
  readonly byOutcome: Record<string, number>;
  readonly lost: number;
  readonly unacked: number;
  readonly pendingAtEnd: number;
  readonly overlappingDispatches: number;
  readonly duplicateProviderCalls: number;
  readonly deferredByGate: number;
  readonly maxOutstanding: number;
  readonly maxLagMs: number;
  readonly lastAckMs: number;
  readonly maxDispatchMs: number;
  readonly maxIdleAtAckMs: number;
  readonly reclaims: number;
  readonly reclaimedWhileInFlight: number;
  readonly ackRefused: number;
  readonly touchRefused: number;
  /** CTKL-01 AEA: clock-advancing writes run, and how many of them ran while a post-response write lease was held. */
  readonly clockWrites: number;
  readonly clockWritesUnderLease: number;
  /** CTKL-01 AEA: provider calls that started or ended while a post-response holder held the session lease. */
  readonly providerCallsUnderLease: number;
  /** CTKL-01 AEA: the most dispatches of this one user running at once, across every instance. */
  readonly maxConcurrentUserDispatches: number;
  /** CTKL-01 AEA: executions finished in turn order. */
  readonly finishedInTurnOrder: boolean;
  /** CTKL-01 AEA: lease RPC names called (the 0191 delivery acquire must never appear). */
  readonly leaseRpcNames: readonly string[];
  readonly executions: ReadonlyArray<{ state: string; outcome?: string; stage?: string }>;
}

async function simulate(label: string, scenario: Scenario): Promise<Result> {
  const start = Date.now();
  const inFlight = new Map<string, number>();
  const stream = new FakeStream(turnId => (inFlight.get(turnId) ?? 0) > 0);
  const leaseApi = sessionLeaseApi(scenario.liveCall);
  let clockWrites = 0, clockWritesUnderLease = 0, providerCallsUnderLease = 0, runningDispatches = 0, maxConcurrentUserDispatches = 0;
  const finishOrder: string[] = [];
  const ledger = new FakeLedger(() => { clockWrites++; if (leaseApi.held()) clockWritesUnderLease++; });
  const turnIndex = new Map<string, number>();
  const providerCalls = new Map<string, number>();
  let overlappingDispatches = 0, maxDispatchMs = 0, deferredByGate = 0;
  const latency = (stage: Stage, turnId: string) => { const list = scenario.latency[stage]; return list[(turnIndex.get(turnId) ?? 0) % list.length]; };
  const called = (stage: Stage, turnId: string) => { const key = `${stage}:${turnId}`; providerCalls.set(key, (providerCalls.get(key) ?? 0) + 1); };
  const db = () => sleep(DB_MS);
  const enrichment = {
    readCanonicalSourceTurn: async (context: { sourceTurnId: string }) => { await db(); return { id: context.sourceTurnId, session_id: SESSION, role: 'USER', status: 'COMPLETED', source_turn_id: null, content: 'I keep postponing the thing that matters most to me.', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT' }; },
    // CTKL-01 AEA: the two clock-advancing background writers (housekeeping; the Memory record) through the REAL guard.
    reevaluateWithdrawnHypothesisEvidence: () => withSessionWriteLease(async () => { await db(); clockWrites++; if (leaseApi.held()) clockWritesUnderLease++; }),
    readHimBrainContextMaterialization: async () => { await db(); return { code: 'NO_HIM_BRAIN_CONTEXT' }; },
    evaluateAndWriteMemory: async () => { await db(); return withSessionWriteLease(async () => { await db(); clockWrites++; if (leaseApi.held()) clockWritesUnderLease++; return { decision: 'WRITE', type: 'GOAL', memoryId: randomUUID(), evidenceId: `memory:${randomUUID()}` }; }); },
    readTurnIsMemoryCommand: async () => { await db(); return false; },
    evaluateGenerationEligibility: async () => { await db(); return { eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' }, triggerClassification: { status: 'TRIGGERED', reason: 'RECURRING_PATTERN' }, eligibleEvidence: [] }; },
    readTurnVoiceProvenance: async () => { await db(); return { asrConfidenceBand: 'HIGH' }; },
    readHimHypothesisGenerationContext: async () => { await db(); return { contractVersion: 1, source: 'HIM_STRUCTURED_STATE', contextKind: 'CONVERSATION_SESSION', metrics: [] }; },
    // The real enrichment reads Evidence and active Hypotheses, then makes the ONE generator call; its error propagates.
    generateHypothesisCandidatePlan: async (context: { sourceTurnId: string }, _request: unknown, generator: { generate(request: unknown): Promise<unknown> }) => { await db(); await db(); await generator.generate(context.sourceTurnId); return { code: 'NO_ACCEPTED_CANDIDATES' }; },
  };
  const dispatchers: PostResponseIntelligenceDispatcherService[] = [];
  const consumers: PostResponseIntelligenceConsumerService[] = [];
  const runs: Promise<void>[] = [];
  const controls: InstanceControl[] = [];
  // CTKL-01 AEA: the 0220 readiness read over the ledger (ONE database for every instance). The frontier is established here.
  const readinessApi = { readiness: async (_userId: string, _sessionId: string, turnId: string) => {
    await sleep(DB_MS);
    const index = stream.turns.findIndex(turn => turn.turnId === turnId);
    for (const earlier of stream.turns.slice(0, Math.max(0, index))) {
      const execution = ledger.byTurn.get(earlier.turnId);
      if (!execution || execution.state === 'RUNNING') return { frontier: 'ESTABLISHED' as const, pendingPredecessorTurnId: earlier.turnId };
    }
    return { frontier: 'ESTABLISHED' as const, pendingPredecessorTurnId: null };
  } };
  for (let index = 0; index < scenario.instances; index++) {
    const control: InstanceControl = { frozenUntil: 0, dead: false }; controls.push(control);
    const hold = holdFor(control);
    const providerOf = async (latencyMs: number, timeoutMs: number) => {
      if (leaseApi.held()) providerCallsUnderLease++;
      try { await provider(latencyMs, timeoutMs); } finally { if (leaseApi.held()) providerCallsUnderLease++; await hold(); }
    };
    const authority = { authorize: async (event: { subject_user_id: string; subject_session_id: string; subject_turn_id: string }) => { await db(); await db(); await db(); return { outcome: 'AUTHORIZED', context: { userId: event.subject_user_id, sessionId: event.subject_session_id, sourceTurnId: event.subject_turn_id } }; } };
    const extraction = { extract: async (input: { currentTurn: { id: string } }) => {
      called('INTENT', input.currentTurn.id);
      try { await providerOf(latency('INTENT', input.currentTurn.id), DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS); } catch { return { status: 'NOT_AUTHORIZED', reason: 'PROVIDER_TIMEOUT' }; }
      return { status: 'AUTHORIZED', intent: { problem: { text: 'p', source: 'CURRENT_USER_TURN', sourceTurnId: input.currentTurn.id }, domain: 'GENERAL', scope: { kind: 'CONVERSATION_SESSION', sessionId: SESSION, serialized: `CONVERSATION_SESSION:${SESSION}` }, evidenceIds: [] } };
    } };
    const assembler = { assemble: () => ({ status: 'READY', request: { problem: 'p', domain: 'GENERAL', scope: `CONVERSATION_SESSION:${SESSION}`, evidenceIds: [] } }) };
    // The bound generator: one provider transport bounded by the configured timeout; a timeout THROWS (BrainHypothesisCandidateGenerator).
    const generator = { generate: async (turnId: unknown) => { called('CANDIDATE', turnId as string); await providerOf(latency('CANDIDATE', turnId as string), scenario.candidateTimeoutMs); return []; } };
    const association = {
      prepare: async () => { await db(); return { status: 'PREPARED', snapshot: {} }; },
      proposeAndAuthorize: async (event: { subject_turn_id: string }) => { called('ASSOCIATION', event.subject_turn_id); try { await providerOf(latency('ASSOCIATION', event.subject_turn_id), DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS); } catch { /* the association provider's failure is a proposal of nothing */ } return { status: 'NO_ASSOCIATION' }; },
    };
    const understanding = {
      prepare: async (context: { sourceTurnId: string }) => { await db(); return { turnId: context.sourceTurnId, voiceBand: 'HIGH' }; },
      // A provider failure proposes nothing; the effect still completes (PersonalUnderstandingCaptureService.propose).
      propose: async (plan: { turnId: string }) => { called('UNDERSTANDING', plan.turnId); try { await providerOf(latency('UNDERSTANDING', plan.turnId), DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS); } catch { /* nothing proposed */ } return { items: [], index: [], corrections: [], reaffirmed: [], ended: [], forget: [] }; },
      withoutOtherPeople: (command: unknown) => command,
    };
    const dispatcher = new PostResponseIntelligenceDispatcherService(heldBy(ledger.repository, hold) as never, authority as never, enrichment as never, extraction as never, assembler as never, generator as never, association as never, new PostResponseProviderBudgetService(), undefined, understanding as never);
    const dispatch = dispatcher.dispatch.bind(dispatcher);
    dispatcher.dispatch = async (raw: string) => {
      const turnId = (JSON.parse(raw) as { subject_turn_id: string }).subject_turn_id;
      if ((inFlight.get(turnId) ?? 0) > 0) overlappingDispatches++;
      inFlight.set(turnId, (inFlight.get(turnId) ?? 0) + 1);
      runningDispatches++; maxConcurrentUserDispatches = Math.max(maxConcurrentUserDispatches, runningDispatches);
      const began = Date.now();
      try { const terminal = await dispatch(raw); if (terminal && ledger.byTurn.get(turnId)?.state === 'COMPLETED' && !finishOrder.includes(turnId)) finishOrder.push(turnId); return terminal; }
      finally { runningDispatches--; inFlight.set(turnId, inFlight.get(turnId)! - 1); maxDispatchMs = Math.max(maxDispatchMs, Date.now() - began); }
    };
    const telemetry = { recordPostResponseDispatch: (operation: string, outcome: string) => { if (operation === 'event' && outcome === 'deferred') deferredByGate++; },
    // CTKL-01 AEA Addendum A-7: the readiness-wait histogram (not measured here).
    recordPostResponseReadinessWait: () => undefined };
    // ONE lease table and ONE ledger for every instance (it is PostgreSQL), each instance with its own permit-only gate.
    const gate = new DatabasePostResponseBackgroundGate(UNGATED_BACKGROUND_PERMITS);
    const consumer = new PostResponseIntelligenceConsumerService(stream.consumer(`api-${index + 1}`, control), dispatcher, telemetry as never, gate, heldBy(readinessApi, hold), heldBy(leaseApi, hold) as never);
    dispatchers.push(dispatcher); consumers.push(consumer);
    runs.push((consumer as unknown as { run(): Promise<void> }).run());
  }
  // The live turns: one completed turn every intervalMs (each completed exchange writes ONE outbox event, published once).
  for (let turn = 0; turn < scenario.turns; turn++) {
    const turnId = randomUUID(); turnIndex.set(turnId, turn);
    setTimeout(() => stream.publish(turnId, envelope(turnId)), turn * scenario.intervalMs);
  }
  for (const event of scenario.events ?? []) {
    setTimeout(() => {
      const control = controls[event.instance - 1];
      if (event.kind === 'die') control.dead = true; else control.frozenUntil = Date.now() + (event.forMs ?? 0);
    }, event.atMs);
  }
  await jest.advanceTimersByTimeAsync(scenario.horizonMs);
  // A killed instance is gone: it is neither shut down nor awaited (nothing it started can ever complete).
  const alive = consumers.map((consumer, index) => ({ consumer, run: runs[index], dead: controls[index].dead })).filter(instance => !instance.dead);
  for (const { consumer } of alive) await consumer.onModuleDestroy().catch(() => undefined);
  const stopped = Promise.all(alive.map(instance => instance.run));
  await jest.advanceTimersByTimeAsync(120_000);
  await stopped;

  const executions = stream.turns.map(turn => ledger.byTurn.get(turn.turnId));
  const byOutcome: Record<string, number> = {};
  for (const execution of executions) { const key = execution ? `${execution.state}/${execution.outcome ?? '-'}/${execution.stage ?? '-'}` : 'NO_EXECUTION'; byOutcome[key] = (byOutcome[key] ?? 0) + 1; }
  const result: Result = {
    scenario: label,
    byOutcome,
    lost: executions.filter(execution => !execution || execution.state !== 'COMPLETED').length,
    unacked: stream.outstanding(),
    pendingAtEnd: stream.pending() + stream.undelivered(),
    overlappingDispatches,
    duplicateProviderCalls: [...providerCalls.values()].filter(count => count > 1).length,
    deferredByGate,
    maxOutstanding: stream.stats.maxOutstanding,
    maxLagMs: Math.max(...stream.turns.map(turn => (turn.ackedAt ?? Number.POSITIVE_INFINITY) - turn.publishedAt)),
    lastAckMs: Math.max(...stream.turns.map(turn => (turn.ackedAt ?? Number.POSITIVE_INFINITY) - start)),
    maxDispatchMs,
    maxIdleAtAckMs: stream.stats.maxIdleAtAckMs,
    reclaims: stream.stats.reclaims,
    reclaimedWhileInFlight: stream.stats.reclaimedWhileInFlight,
    ackRefused: stream.stats.ackRefused,
    touchRefused: stream.stats.touchRefused,
    clockWrites, clockWritesUnderLease, providerCallsUnderLease, maxConcurrentUserDispatches,
    finishedInTurnOrder: finishOrder.every((turnId, i) => i === 0 || (turnIndex.get(turnId) ?? 0) > (turnIndex.get(finishOrder[i - 1]) ?? 0)),
    leaseRpcNames: [...new Set(leaseApi.calls)].sort(),
    executions: executions.map(execution => ({ state: execution?.state ?? 'NONE', outcome: execution?.outcome, stage: execution?.stage })),
  };
  process.stdout.write(`[CTKL-01 consecutive-turns proof] ${JSON.stringify({ ...result, executions: undefined })}\n`);
  return result;
}

const justUnder = (timeoutMs: number) => [timeoutMs - 100];
/** Every provider stage answers 100 ms before its configured timeout: the slowest execution the configuration admits. */
const worstCase = (candidateTimeoutMs: number): Record<Stage, readonly number[]> => ({
  UNDERSTANDING: justUnder(DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS),
  ASSOCIATION: justUnder(DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS),
  INTENT: justUnder(DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS),
  CANDIDATE: justUnder(candidateTimeoutMs),
});
/** CTKL-01 §8: GPT-6 Luna at `medium` answered the candidate role in 3 967 / 6 489 / 5 987 ms; the other stages are typical. */
const measured: Record<Stage, readonly number[]> = { UNDERSTANDING: [3_000], ASSOCIATION: [2_000], INTENT: [2_000], CANDIDATE: [3_967, 6_489, 5_987] };
const LIVE_CALL = { turns: 6, intervalMs: 3_000, horizonMs: 600_000 } as const;

function expectNoLossNoOverlap(result: Result): void {
  expect(result.byOutcome).toEqual({ 'COMPLETED/COMPLETED/DONE': LIVE_CALL.turns });
  expect(result.lost).toBe(0);
  expect(result.unacked).toBe(0);
  expect(result.pendingAtEnd).toBe(0);
  expect(result.overlappingDispatches).toBe(0);
  expect(result.duplicateProviderCalls).toBe(0);
}

describe('CTKL-01 §8 - consecutive live turns through the real post-response consumer, gate, write lease guard and dispatcher', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.spyOn(Math, 'random').mockReturnValue(0.5); });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  it('models the exact stream calls the production consumer makes and the configured timeouts it is proving', () => {
    const source = readFileSync(join(__dirname, 'redis-post-response-consumer.ts'), 'utf8');
    expect(source).toContain(`async read(count=${STREAM_COUNT})`);
    expect(source).toContain(`{COUNT:count,BLOCK:${READ_BLOCK_MS}}`);
    expect(source).toContain(`xAutoClaim(this.stream,this.group,this.consumer,${XAUTOCLAIM_MIN_IDLE_MS},'0-0',{COUNT:${RECLAIM_COUNT}})`);
    // CTKL-01 F-7 as amended by the AEA (S1): the consumer reads only what it can hold (2 x POST_RESPONSE_CONCURRENCY); it
    // asked for ONE per read before. Every held entry is refreshed by the heartbeat.
    const consumerSource = readFileSync(join(__dirname, 'post-response-intelligence-consumer.service.ts'), 'utf8');
    expect(consumerSource).toContain('const read = await this.redis.read(room);');
    expect(consumerSource).toContain('private readonly capacity = 2 * this.concurrency;');
    expect(DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS).toBe(10_000);
    // The provider stages of ONE execution run strictly in sequence; their timeouts bound its provider time.
    const providerBound = (candidate: number) => DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS + DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS + DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS + candidate;
    expect(providerBound(5_000)).toBe(23_000);
    expect(providerBound(10_000)).toBe(28_000);
    expect(providerBound(10_000)).toBeLessThan(XAUTOCLAIM_MIN_IDLE_MS);
    expect(providerBound(10_000)).toBeLessThan(SESSION_LEASE_MS);
  });

  it('one API instance, live call: six turns 3 s apart with every stage just under its timeout all complete, once each, and the queue drains (10 s and 5 s)', async () => {
    const at10 = await simulate('1 instance, live call, worst case, candidate timeout 10 s', { instances: 1, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000) });
    expectNoLossNoOverlap(at10);
    expect(at10.reclaimedWhileInFlight).toBe(0);
    const at5 = await simulate('1 instance, live call, worst case, candidate timeout 5 s', { instances: 1, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 5_000, latency: worstCase(5_000) });
    expectNoLossNoOverlap(at5);
    // Serial consumption: the backlog is bounded by the turns of the call and fully drained after it.
    expect(at10.maxOutstanding).toBeLessThanOrEqual(LIVE_CALL.turns);
    expect(at10.lastAckMs).toBeLessThan(LIVE_CALL.turns * (at10.maxDispatchMs + 1_000) + 1_000);
  });

  it('the measured GPT-6 Luna latencies: at 5 s the slower candidate calls are quarantined (knowledge lost), at 10 s every turn completes', async () => {
    const at5 = await simulate('1 instance, live call, measured latencies, candidate timeout 5 s', { instances: 1, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 5_000, latency: measured });
    expect(at5.byOutcome).toEqual({ 'COMPLETED/COMPLETED/DONE': 2, 'QUARANTINED/INDETERMINATE_EFFECT/CANDIDATE_PROVIDER': 4 });
    const at10 = await simulate('1 instance, live call, measured latencies, candidate timeout 10 s', { instances: 1, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: measured });
    expectNoLossNoOverlap(at10);
  });

  it('two API instances, live call: the session lease is untouched and an entry in progress is never reclaimed', async () => {
    const result = await simulate('2 instances, live call, worst case, candidate timeout 10 s', { instances: 2, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000) });
    expectNoLossNoOverlap(result);
    expect(result.reclaimedWhileInFlight).toBe(0);
  });

  // CTKL-01 AEA (M1 + S3 + M3): in a live call every clock-advancing write runs inside the short session write lease, no
  // provider call ever runs while post-response holds the lease, the gate never takes the delivery lease, and one user's
  // executions never overlap and finish in turn order - on one instance and across two.
  it('AEA: the session lease covers protected writes only, never a provider call; one user\'s turns run one at a time, in order', async () => {
    for (const instances of [1, 2]) {
      const live = await simulate(`AEA ${instances} instance(s), live call, worst case, candidate timeout 10 s`, { instances, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000) });
      expectNoLossNoOverlap(live);
      // Per completed execution here: housekeeping, Memory record, capture, persistence, confidence, final gap sync (the
      // update batch and its gap sync run only after an AUTHORIZED association; this model's association proposes nothing).
      expect(live.clockWrites).toBe(6 * LIVE_CALL.turns);
      expect(live.clockWritesUnderLease).toBe(live.clockWrites);
      expect(live.providerCallsUnderLease).toBe(0);
      expect(live.leaseRpcNames).toEqual(['server_acquire_session_semantic_write_lease_v1', 'server_release_session_semantic_lease_v1']);
      expect(live.maxConcurrentUserDispatches).toBe(1);
      expect(live.finishedInTurnOrder).toBe(true);
      const text = await simulate(`AEA ${instances} instance(s), text session, worst case, candidate timeout 10 s`, { instances, liveCall: false, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000) });
      expectNoLossNoOverlap(text);
      expect(text.clockWritesUnderLease).toBe(0); // NOT_REQUIRED, asked once per dispatch and remembered
      expect(text.leaseRpcNames).toEqual(['server_acquire_session_semantic_write_lease_v1']);
      expect(text.maxConcurrentUserDispatches).toBe(1);
      expect(text.finishedInTurnOrder).toBe(true);
    }
  });

  // CTKL-01 F-7 REGRESSION (was the `it.failing` DEFECT test of 5c253d3b). Before F-7, with more than one API instance and
  // no session lease, XAUTOCLAIM handed another instance an entry the first was still working on (or still held in its local
  // batch of 10); the duplicate delivery saw a CLAIMED effect and quarantined the turn: 3 of 6 lost at 5 s and at 10 s.
  it('F-7 REGRESSION: two API instances, no session lease - every consecutive turn completes once, at 5 s and at 10 s', async () => {
    for (const candidateTimeoutMs of [5_000, 10_000]) {
      const result = await simulate(`2 instances, text session, worst case, candidate timeout ${candidateTimeoutMs / 1000} s`, { instances: 2, liveCall: false, ...LIVE_CALL, candidateTimeoutMs, latency: worstCase(candidateTimeoutMs) });
      expectNoLossNoOverlap(result);
      expect(result.reclaimedWhileInFlight).toBe(0);
      expect(result.ackRefused).toBe(0);
    }
  });

  it('F-7: three API instances, text and live call, worst case and measured latencies - nothing lost, nothing run twice, nothing reclaimed in progress', async () => {
    for (const liveCall of [false, true]) {
      for (const [name, latency] of [['worst case', worstCase(10_000)], ['measured latencies', measured]] as const) {
        const result = await simulate(`3 instances, ${liveCall ? 'live call' : 'text session'}, ${name}, candidate timeout 10 s`, { instances: 3, liveCall, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency });
        expectNoLossNoOverlap(result);
        expect(result.reclaimedWhileInFlight).toBe(0);
      }
    }
  });

  // A genuine stall (event loop or process frozen 90 s, far past the 30 s window): the entry is LEGITIMATELY reclaimed.
  // Fence 1 (Redis ownership): the stalled worker's late heartbeat and its ACK are refused - it neither steals the entry
  // back nor acknowledges it from under its new owner. Fence 2 (the 0022 ledger, unchanged): the reclaiming delivery finds
  // the stalled execution's CLAIMED provider effect and quarantines it as genuinely indeterminate (EFFECT_RECOVERY); the
  // stalled worker's late completion is refused. No provider runs twice and no effect is written twice.
  it('F-7: a worker stalled past the window is legitimately reclaimed, fenced in Redis and in the ledger, with no duplicate execution or knowledge', async () => {
    const result = await simulate('2 instances, text session, worst case, instance 1 stalls 90 s at 15 s', { instances: 2, liveCall: false, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000), events: [{ atMs: 15_000, instance: 1, kind: 'stall', forMs: 90_000 }] });
    expect(result.reclaimedWhileInFlight).toBe(1);
    expect(result.byOutcome).toEqual({ 'COMPLETED/COMPLETED/DONE': LIVE_CALL.turns - 1, 'QUARANTINED/INDETERMINATE_EFFECT/EFFECT_RECOVERY': 1 });
    expect(result.duplicateProviderCalls).toBe(0);
    expect(result.touchRefused).toBeGreaterThanOrEqual(1);
    expect(result.ackRefused).toBe(1);
    expect(result.unacked).toBe(0);
    expect(result.pendingAtEnd).toBe(0);
  });

  // RE-ANCHORED by the CTKL-01 AEA (Product Owner decision of 2026-12-05): before it, the post-response delivery held the
  // 0191 session lease for its whole execution, so in a live call the stalled worker's lease DEFERRED the reclaiming
  // delivery until the stall ended, and the turn completed. The delivery no longer holds the session lease (only each
  // short clock-advancing write does, and a write lease held by a stalled worker lapses after 15 s), so a live call's stall
  // is now fenced exactly like a text session's: in Redis (the late heartbeat and ACK refused) and in the ledger (the
  // reclaiming delivery quarantines the genuinely indeterminate CLAIMED effect). Nothing runs twice and nothing overlaps.
  it('F-7: in a live call the same stall is fenced in Redis and in the ledger exactly as in a text session (the delivery no longer holds the session lease)', async () => {
    const result = await simulate('2 instances, live call, worst case, instance 1 stalls 90 s at 15 s', { instances: 2, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000), events: [{ atMs: 15_000, instance: 1, kind: 'stall', forMs: 90_000 }] });
    expect(result.reclaimedWhileInFlight).toBe(1);
    expect(result.byOutcome).toEqual({ 'COMPLETED/COMPLETED/DONE': LIVE_CALL.turns - 1, 'QUARANTINED/INDETERMINATE_EFFECT/EFFECT_RECOVERY': 1 });
    expect(result.duplicateProviderCalls).toBe(0);
    // The one overlap is the stalled worker's own dispatch beside the delivery that legitimately reclaimed it - fenced by
    // the ledger (the reclaimer quarantines; the stalled dispatch's late claims and completions are refused), as in text.
    expect(result.overlappingDispatches).toBe(1);
    expect(result.ackRefused).toBe(1);
    expect(result.unacked).toBe(0);
    expect(result.pendingAtEnd).toBe(0);
  });

  // A consumer killed mid-dispatch sends no heartbeat: every entry it held is reclaimed after the unchanged 30 s window and
  // the ledger's existing recovery decides its one running turn. RE-ANCHORED by the CTKL-01 AEA (S1): a consumer now holds up
  // to 2 x POST_RESPONSE_CONCURRENCY entries (it read ONE at a time before), so a dead consumer can leave more than one held
  // entry - none of them started (one dispatch per user), each reclaimed after the window and run by the survivor.
  it('F-7: a consumer killed mid-dispatch is reclaimed after the window; the ledger decides its turn and no unstarted entry is lost', async () => {
    const result = await simulate('2 instances, text session, worst case, instance 1 killed at 40 s', { instances: 2, liveCall: false, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000), events: [{ atMs: 40_000, instance: 1, kind: 'die' }] });
    expect(result.reclaims).toBeGreaterThanOrEqual(1);
    expect(result.reclaimedWhileInFlight).toBe(1); // the dead worker's dispatch never returns; nothing else it held had started
    expect(result.unacked).toBe(0);
    expect(result.pendingAtEnd).toBe(0);
    expect(result.duplicateProviderCalls).toBe(0);
    expect(result.byOutcome['COMPLETED/COMPLETED/DONE']).toBeGreaterThanOrEqual(LIVE_CALL.turns - 1);
    expect(result.lost).toBe(result.byOutcome['QUARANTINED/INDETERMINATE_EFFECT/EFFECT_RECOVERY'] ?? 0);
  });
});
