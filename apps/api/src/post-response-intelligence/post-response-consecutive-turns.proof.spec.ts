// CTKL-01 §8 follow-up (Product Owner, 2026-12-05): "verify that the increased post-response hypothesis generation timeout
// does not cause analytical backlog or knowledge loss during consecutive live turns."
//
// This proof drives consecutive ConversationTurnCompleted deliveries through the REAL consumer loop
// (PostResponseIntelligenceConsumerService.run/cycle), the REAL dispatcher (every stage, the provider budget, the claims)
// and the REAL post-response background gate (DatabasePostResponseBackgroundGate - since the CTKL-01 Analysis Execution
// Architecture, Product Owner decision of 2026-12-05, the shared permit only). Post-response takes NO session lease at all
// (CTKL-01 Addendum D, 0222: the short write lease of 0220 was retired before shipping). Everything below them is an
// in-memory model on jest's fake clock - no network, no provider, no real sleeping:
//   - Redis Streams consumer group: XREADGROUP '>' COUNT n (the consumer asks for 1 since CTKL-01 F-7; default 10) BLOCK 1000
//     and XAUTOCLAIM min-idle 30 000 COUNT 1 (was 10 before F-7), exactly the calls redis-post-response-consumer.ts makes
//     (pinned by a source check below), with the pending-entries list (PEL),
//     delivery time and owner per entry;
//   - the execution ledger with the 0022 semantics: one execution per source turn, acquire = insert-or-return (+1 attempt
//     when RUNNING under another id), claim only while RUNNING and only once, completion only while RUNNING and CLAIMED,
//     finish only while RUNNING; and, since CTKL-01 C-16 (0224), the owner fence: every command runs only for the current
//     attempt (and the attempt holding the effect's claim), an interrupted effect is re-claimed ONCE by a later attempt,
//     and MEMORY_WRITE is recovered from its durable outcome (the 0152 attribution the fenced writer records);
//   - the Session Semantic Clock (current_sp, same_sp_event_sequence) and the world Thread identity version, and the live
//     semantic establishment that commits against them (MODELLED): in a call the call-analysis worker, one item at a time
//     per session under its unchanged claim-time 0191 lease; in text one establishment at a time per session. Each of the
//     seven clock-advancing post-response writes advances only the Same-SP sequence (0072), and interleaves freely with the
//     establishment. Under 0222 an establishment's commit refuses only when current_sp or the identity version moved; the
//     v1 rule (also refusing on a Same-SP sequence move) is kept only as a labelled COUNTERFACTUAL;
//   - the readiness read of 0220 (server_post_response_readiness_v1): the frontier is always established here; the
//     pending predecessor is the earliest earlier completed turn of the user whose execution is absent or RUNNING;
//   - every provider stage as "answers after its latency, or throws TIMEOUT at its configured timeout" - the candidate
//     generator throws exactly like BrainHypothesisCandidateGenerator, so the dispatcher's own catch decides the outcome.
// Each database round trip costs DB_MS of fake time.
//
// CTKL-01 F-7 (Product Owner approval, 2026-12-05): the Redis model also carries the fenced ownership the corrected adapter
// gives the consumer - `touch` refreshes an entry's idle time and `ack` acknowledges it ONLY while the PEL names that
// consumer as the owner - and an instance can be STALLED (every Redis, ledger, readiness and provider step it would take waits
// until the stall ends, heartbeat included) or KILLED (none of them ever completes again).
import { HypothesisCandidateGeneratorError } from '../hypothesis/hypothesis-candidate-generator-provider.types';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { POST_RESPONSE_HEARTBEAT_MS, PostResponseIntelligenceConsumerService } from './post-response-intelligence-consumer.service';
import { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import { PostResponseProviderBudgetService } from './post-response-provider-budget.service';
import type { IntelligenceEffectState, PostResponseRedisConsumer, RedisRuntimeEventEntry } from './post-response-intelligence.types';
import { DatabasePostResponseBackgroundGate } from '../live-analysis/post-response-background-gate';
import { UNGATED_BACKGROUND_PERMITS } from '../live-analysis/background-permits';
import { DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS } from '../hypothesis/hypothesis-candidate-generator-provider.config';
import { DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS } from '../hypothesis/hypothesis-intent-extraction-provider.config';
import { HypothesisIntentExtractionProviderError } from '../hypothesis/hypothesis-intent-extraction-provider.types';
import { DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS } from '../hypothesis/hypothesis-evidence-association-provider.config';
import { DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS } from '../personal-understanding/personal-understanding-capture-provider.config';

const XAUTOCLAIM_MIN_IDLE_MS = 30_000; // redis-post-response-consumer.ts reclaim()
const STREAM_COUNT = 10; // XREADGROUP default COUNT of RedisPostResponseConsumer.read()
const RECLAIM_COUNT = 1; // CTKL-01 F-7: XAUTOCLAIM COUNT of RedisPostResponseConsumer.reclaim()
const READ_BLOCK_MS = 1_000; // XREADGROUP BLOCK
const SESSION_LEASE_MS = 120_000; // 0191 call_analysis_policy_v1().item_lease_seconds
const CU_MS = 10_600; // the measured high semantic-establishment (CU) latency of the backlog proof (CU high)
const SEGMENTATION_MS = 1_000; // the part of an establishment a stale re-evaluation does not repeat (backlog proof)
const WORKER_RETRY_MS = 2_000; // the bounded retry delay after a counted provider failure (backlog proof, MODELLED)
const DB_MS = 50;
// CTKL-01 C-16: a canonical durable intent names at least one Evidence (recoverDurableIntentProviderResult), so a recovered
// execution can read back the intent its first delivery completed.
const INTENT_EVIDENCE = `memory:${randomUUID()}`;
const USER = randomUUID();
const SESSION = randomUUID();

type Stage = 'UNDERSTANDING' | 'ASSOCIATION' | 'INTENT' | 'CANDIDATE';
interface Scenario {
  /** CTKL-01 Addendum D: the analysis commit rule (0222 exact inputs by default; v1's sequence check as a COUNTERFACTUAL). */
  readonly commitRule?: CommitRule;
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
// CTKL-01 C-16 (review F1): the REAL throw of a provider that outran its deadline - the candidate generator's typed TIMEOUT
// (the adapters' own classification). The other stages' services absorb it, as in production.
async function provider(latencyMs: number, timeoutMs: number): Promise<void> {
  await sleep(Math.min(latencyMs, timeoutMs));
  if (latencyMs > timeoutMs) throw new HypothesisCandidateGeneratorError('TIMEOUT');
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

interface Execution { id: string; turnId: string; state: 'RUNNING' | 'COMPLETED' | 'SKIPPED' | 'QUARANTINED' | 'FAILED'; attempt_count: number; outcome?: string; stage?: string; effects: Map<string, IntelligenceEffectState>;
  /** CTKL-01 C-16 (0224): which attempt holds each fenced claim, and the attempt it was recovered from (null: never). */
  claims: Map<string, { claimAttempt: number; recoveredFrom: number | null }>;
  /** The Memory the fenced writer committed for this execution (0152: one per execution, attributed atomically). */
  memory?: string }

/** The 0022 execution ledger (and the typed completions after it), in memory. */
class FakeLedger {
  readonly byTurn = new Map<string, Execution>();
  reclaims = 0;
  automaticRedrives = 0;
  private readonly byId = new Map<string, Execution>();
  private async rpc<T>(work: () => T): Promise<T> { await sleep(DB_MS); return work(); }
  /** CTKL-01 Addendum D: a clock-advancing write - ONE RPC (no lease around it), recorded by `onWrite`. */
  constructor(private readonly onWrite: (name: string) => void = () => undefined) {}
  private write<T>(name: string, work: () => T): Promise<T> { return this.rpc(() => { this.onWrite(name); return work(); }); }
  private running(id: string): Execution | undefined { const execution = this.byId.get(id); return execution?.state === 'RUNNING' ? execution : undefined; }
  /** CTKL-01 C-16 (0224 post_response_owner_fence_v1): the current owner of a RUNNING execution, holding the effect's claim when named. */
  private owner(id: string, attempt: number, key?: string): Execution | undefined {
    const execution = this.running(id);
    if (!execution || execution.attempt_count !== attempt) return undefined;
    if (key !== undefined && (execution.effects.get(key)?.state !== 'CLAIMED' || execution.claims.get(key)?.claimAttempt !== attempt)) return undefined;
    return execution;
  }
  /** Counts what the fence refused (a stale owner's command). */
  readonly fenced = { refused: 0 };
  private complete(id: string, key: string, attempt: number, code: string, payload: unknown = null, reference: string | null = null): boolean {
    const execution = this.owner(id, attempt, key);
    if (!execution) { this.fenced.refused++; return false; }
    execution.effects.set(key, { effect_key: key, state: 'COMPLETED', result_code: code, result_reference: reference, result_payload: payload } as never);
    return true;
  }
  /** The fenced post-response Memory writer (0224 background_record_memory_v2 over 0152): one attributed Memory per execution. */
  writeMemory(turnId: string, attempt: number): { outcome: 'CREATED' | 'ALREADY_RECORDED' | 'OWNER_FENCED'; memoryId?: string } {
    const execution = this.byTurn.get(turnId);
    if (!execution || !this.owner(execution.id, attempt, 'MEMORY_WRITE')) { this.fenced.refused++; return { outcome: 'OWNER_FENCED' }; }
    if (execution.memory) return { outcome: 'ALREADY_RECORDED', memoryId: execution.memory };
    execution.memory = randomUUID(); this.memoriesWritten++;
    return { outcome: 'CREATED', memoryId: execution.memory };
  }
  memoriesWritten = 0;
  private insertCompleted(id: string, key: string, code: string, attempt: number): boolean {
    const execution = this.owner(id, attempt); if (!execution || execution.effects.has(key)) return false;
    execution.effects.set(key, { effect_key: key, state: 'COMPLETED', result_code: code, result_reference: null, result_payload: null } as never);
    return true;
  }
  readonly repository = {
    acquire: (input: { id: string; eventId: string; userId: string; sessionId: string; sourceTurnId: string; processingPath: 'FAST' | 'DEEP' | null; safetyDisposition: string | null }) => this.rpc(() => {
      let execution = this.byTurn.get(input.sourceTurnId);
      if (!execution) { execution = { id: input.id, turnId: input.sourceTurnId, state: 'RUNNING', attempt_count: 1, effects: new Map(), claims: new Map() }; this.byTurn.set(input.sourceTurnId, execution); this.byId.set(input.id, execution); }
      else if (execution.state === 'RUNNING' && execution.id !== input.id) execution.attempt_count = Math.min(execution.attempt_count + 1, 5);
      return { id: execution.id, event_id: input.eventId, user_id: input.userId, session_id: input.sessionId, source_turn_id: input.sourceTurnId, event_version: '2.0', processing_path: input.processingPath, safety_disposition: input.safetyDisposition, state: execution.state, attempt_count: execution.attempt_count };
    }),
    effects: (id: string) => this.rpc(() => { const execution = this.byId.get(id); return [...(execution?.effects.values() ?? [])].map(effect => ({ ...effect,
      claim_attempt: execution!.claims.get(effect.effect_key)?.claimAttempt ?? null, recovered_from_attempt: execution!.claims.get(effect.effect_key)?.recoveredFrom ?? null })).sort((a, b) => a.effect_key.localeCompare(b.effect_key)); }),
    claim: (id: string, key: string, attempt: number) => this.rpc(() => {
      const execution = this.owner(id, attempt); if (!execution) { this.fenced.refused++; return false; } if (execution.effects.has(key)) return false;
      execution.effects.set(key, { effect_key: key, state: 'CLAIMED', result_code: null, result_reference: null, result_payload: null } as never);
      execution.claims.set(key, { claimAttempt: attempt, recoveredFrom: null }); return true;
    }),
    // CTKL-01 C-16 (0224 reclaim_post_response_intelligence_effect_v1): the ONE take-over of an interrupted claim.
    reclaim: (id: string, key: string, attempt: number) => this.rpc(() => {
      const execution = this.owner(id, attempt); if (!execution) return 'FENCED';
      if (execution.effects.get(key)?.state !== 'CLAIMED') return 'NOT_CLAIMED';
      const held = execution.claims.get(key);
      if (held?.claimAttempt === attempt) return 'RECLAIMED';
      if (held && held.recoveredFrom !== null) return 'RECOVERY_EXHAUSTED';
      execution.claims.set(key, { claimAttempt: attempt, recoveredFrom: held?.claimAttempt ?? 0 }); this.reclaims++;
      return 'RECLAIMED';
    }),
    // Task 6 OC (0230 redrive_post_response_recovery_automatically_v1): the current owner's automatic re-drive of an effect whose
    // one recovery an EARLIER attempt used; never at the 0022 ceiling; never for a committed Memory write.
    redriveRecoveryAutomatically: (id: string, key: string, attempt: number) => this.rpc(() => {
      const execution = this.owner(id, attempt); if (!execution) return 'FENCED';
      if (attempt >= 5) return 'DELIVERY_CEILING';
      const held = execution.claims.get(key);
      if (execution.effects.get(key)?.state !== 'CLAIMED' || !held || held.recoveredFrom === null || held.claimAttempt >= attempt) return 'NOT_EXHAUSTED';
      if (key === 'MEMORY_WRITE' && execution.memory) return 'NOT_EXHAUSTED';
      execution.claims.set(key, { claimAttempt: held.claimAttempt, recoveredFrom: null }); this.automaticRedrives++;
      return 'REDRIVEN';
    }),
    // CTKL-01 C-16 A2 (0224 recover_post_response_memory_write_v1): the durable outcome decides; never a blind replay.
    recoverMemoryWrite: (id: string, attempt: number) => this.rpc(() => {
      const execution = this.owner(id, attempt); if (!execution) return { outcome: 'FENCED' };
      if (execution.effects.get('MEMORY_WRITE')?.state !== 'CLAIMED') return { outcome: 'NOT_CLAIMED' };
      const held = execution.claims.get('MEMORY_WRITE');
      if (!execution.memory) {
        if (held?.claimAttempt === attempt) return { outcome: 'RECLAIMED' };
        if (held && held.recoveredFrom !== null) return { outcome: 'RECOVERY_EXHAUSTED' };
        execution.claims.set('MEMORY_WRITE', { claimAttempt: attempt, recoveredFrom: held?.claimAttempt ?? 0 }); this.reclaims++;
        return { outcome: 'RECLAIMED' };
      }
      execution.claims.set('MEMORY_WRITE', { claimAttempt: attempt, recoveredFrom: held?.recoveredFrom ?? held?.claimAttempt ?? 0 });
      this.complete(id, 'MEMORY_WRITE', attempt, 'FRESH_EVIDENCE_CREATED', null, `memory:${execution.memory}`);
      return { outcome: 'COMPLETED', disposition: 'CURRENT', freshEvidenceId: `memory:${execution.memory}` };
    }),
    completeMemory: (id: string, result: { decision: string; evidenceId?: string }, attempt: number) => this.rpc(() => result.decision === 'SKIP' ? this.complete(id, 'MEMORY_WRITE', attempt, 'NO_FRESH_EVIDENCE') : this.complete(id, 'MEMORY_WRITE', attempt, 'FRESH_EVIDENCE_CREATED', null, result.evidenceId ?? null)),
    completeUnderstandingCapture: (id: string, _command: unknown, attempt: number) => this.write('complete_post_response_personal_capture_v8', () => this.complete(id, 'UNDERSTANDING_CAPTURE_PROVIDER', attempt, 'NO_UNDERSTANDING_RECORDED') ? 'COMPLETED' : 'NO_OP'),
    completeAssociation: (id: string, result: { code: string }, attempt: number) => this.rpc(() => this.complete(id, 'ASSOCIATION_PROVIDER', attempt, result.code)),
    completeIntent: (id: string, result: { status: string; intent?: unknown }, attempt: number) => this.rpc(() => this.complete(id, 'INTENT_PROVIDER', attempt, result.status === 'AUTHORIZED' ? 'INTENT_AUTHORIZED' : 'INTENT_NOT_AUTHORIZED', result.intent ?? null)),
    buildSubjectGroundingUniverse: (id: string) => this.rpc(() => ({ status: 'ESTABLISHED', universe: { executionId: id, frontierSp: null, entries: [] } })),
    completeCandidateProvider: (id: string, plan: { code: string }, attempt: number) => this.rpc(() => this.complete(id, 'CANDIDATE_PROVIDER', attempt, plan.code)),
    persistHypothesisGeneration: (id: string, attempt: number) => this.write('persist_post_response_hypothesis_generation_v2', () => this.complete(id, 'HYPOTHESIS_PERSISTENCE', attempt, 'HYPOTHESES_PERSISTED', [])),
    executeHypothesisUpdateBatch: () => this.write('execute_post_response_hypothesis_update_batch_v2', () => false),
    executeConfidenceBatch: (id: string, attempt: number) => this.write('execute_post_response_confidence_batch_v2', () => this.insertCompleted(id, 'CONFIDENCE_BATCH', 'NO_CONFIDENCE_TARGETS', attempt) ? 'COMPLETED' : 'NO_OP'),
    completeHimBrainContextMaterialization: (id: string, _result: unknown, attempt: number) => this.rpc(() => this.insertCompleted(id, 'HIM_BRAIN_CONTEXT_MATERIALIZATION', 'NO_HIM_BRAIN_CONTEXT', attempt) ? 'COMPLETED' : 'NO_OP'),
    // QIR-006: the stable v1 entry point; idempotent and deliberately unfenced (0224 header), so it re-derives the same gaps.
    syncInformationGaps: (_id: string) => this.write('sync_post_response_information_gaps_v1', () => ({ status: 'NO_INFORMATION_GAPS', gaps: [] })),
    finish: (id: string, state: Execution['state'], outcome: string, stage: string, attempt: number) => this.rpc(() => {
      const execution = this.owner(id, attempt); if (!execution) { this.fenced.refused++; return false; }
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

/** The analysis commit rule: 0222's exact inputs (production), or v1's Same-SP sequence check (a labelled COUNTERFACTUAL). */
type CommitRule = 'EXACT_INPUTS' | 'SAME_SP_SEQUENCE';
interface AnalysisStats {
  /** Same-SP advances by the seven post-response writes, and how many of them landed while an establishment was in progress. */
  clockWrites: number; clockWritesDuringEstablishment: number;
  /** STALE refusals caused ONLY by post-response Same-SP advances (false conflicts) / by a genuine current_sp or identity move. */
  staleFromPostResponse: number; genuineStale: number;
  /** Paid establishment work beyond the first evaluation: stale re-evaluations and re-runs after a counted provider failure. */
  paidReEvaluations: number; providerFailures: number; providerFreeUnits: number; commits: number;
}
/**
 * CTKL-01 Addendum D (MODELLED, the same model as the backlog proof): the Session Semantic Clock, the world Thread identity
 * version, and the semantic establishment that reads its token when it starts and commits after its computation under
 * `rule` - with R16's one shared re-evaluation and L5's three paid attempts. One establishment at a time per session.
 */
class AnalysisModel {
  readonly stats: AnalysisStats = { clockWrites: 0, clockWritesDuringEstablishment: 0, staleFromPostResponse: 0, genuineStale: 0, paidReEvaluations: 0, providerFailures: 0, providerFreeUnits: 0, commits: 0 };
  private readonly clock = { sp: 0, seq: 0 };
  private readonly identity = 0; // no world Thread identity move in these scenarios
  private establishing = false;
  private queue: Promise<void> = Promise.resolve();
  constructor(private readonly rule: CommitRule) {}
  /** One clock-advancing post-response write (0072 reserve_session_same_sp_event_v1: the Same-SP sequence only). */
  advanceSameSp(): void { this.clock.seq++; this.stats.clockWrites++; if (this.establishing) this.stats.clockWritesDuringEstablishment++; }
  /** The exchange's establishment, queued behind the session's earlier ones (six items: the chain stays short). */
  enqueue(onCommitted: () => void): void {
    this.queue = this.queue.then(async () => { this.establishing = true; try { await this.establish(); onCommitted(); } finally { this.establishing = false; } });
  }
  private async establish(): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      let token = { ...this.clock, identity: this.identity };
      let computeMs = CU_MS + 6 * DB_MS;
      let retriesLeft = 1;
      for (;;) {
        await sleep(computeMs);
        const inputsMoved = this.clock.sp !== token.sp || this.identity !== token.identity;
        const sequenceMoved = this.clock.seq !== token.seq;
        if (!inputsMoved && !(this.rule === 'SAME_SP_SEQUENCE' && sequenceMoved)) { this.clock.sp++; this.clock.seq = 0; this.stats.commits++; return; }
        if (inputsMoved) this.stats.genuineStale++; else this.stats.staleFromPostResponse++;
        if (retriesLeft === 0) break;
        retriesLeft--; this.stats.paidReEvaluations++;
        token = { ...this.clock, identity: this.identity };
        computeMs = Math.max(0, CU_MS - SEGMENTATION_MS) + 2 * DB_MS;
      }
      this.stats.providerFailures++;
      if (attempt >= 3) { this.clock.sp++; this.clock.seq = 0; this.stats.providerFreeUnits++; this.stats.commits++; return; }
      this.stats.paidReEvaluations++;
      await sleep(WORKER_RETRY_MS);
    }
  }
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
  /** CTKL-01 C-16: the most provider requests any ONE stage of any ONE turn made (1 = none repeated; 2 = one bounded recovery). */
  readonly maxCallsPerStageTurn: number;
  /** CTKL-01 C-16: durable re-claims (one per recovered interrupted effect), fenced stale commands, Memories written. */
  readonly recoveries: number;
  /** Task 6 OC (0230): automatic re-drives of an exhausted recovery (at most two per execution). */
  readonly automaticRedrives: number;
  readonly fencedRefusals: number;
  readonly memoriesWritten: number;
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
  /** CTKL-01 Addendum D: the clock writes, the establishment's refusals and re-evaluations, its commits. */
  readonly analysis: AnalysisStats;
  /** CTKL-01 Addendum D: semantic establishments not committed by the end of the run. */
  readonly uncommittedEstablishments: number;
  /** CTKL-01 AEA: the most dispatches of this one user running at once, across every instance. */
  readonly maxConcurrentUserDispatches: number;
  /** CTKL-01 AEA: executions finished in turn order. */
  readonly finishedInTurnOrder: boolean;
  readonly executions: ReadonlyArray<{ state: string; outcome?: string; stage?: string }>;
}

async function simulate(label: string, scenario: Scenario): Promise<Result> {
  const start = Date.now();
  const inFlight = new Map<string, number>();
  const stream = new FakeStream(turnId => (inFlight.get(turnId) ?? 0) > 0);
  const analysis = new AnalysisModel(scenario.commitRule ?? 'EXACT_INPUTS');
  let runningDispatches = 0, maxConcurrentUserDispatches = 0, committedEstablishments = 0;
  const finishOrder: string[] = [];
  const ledger = new FakeLedger(() => analysis.advanceSameSp());
  const turnIndex = new Map<string, number>();
  const providerCalls = new Map<string, number>();
  let overlappingDispatches = 0, maxDispatchMs = 0, deferredByGate = 0;
  const latency = (stage: Stage, turnId: string) => { const list = scenario.latency[stage]; return list[(turnIndex.get(turnId) ?? 0) % list.length]; };
  const called = (stage: Stage, turnId: string) => { const key = `${stage}:${turnId}`; providerCalls.set(key, (providerCalls.get(key) ?? 0) + 1); };
  const db = () => sleep(DB_MS);
  const enrichment = {
    readCanonicalSourceTurn: async (context: { sourceTurnId: string }) => { await db(); return { id: context.sourceTurnId, session_id: SESSION, role: 'USER', status: 'COMPLETED', source_turn_id: null, content: 'I keep postponing the thing that matters most to me.', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT' }; },
    // CTKL-01 Addendum D: the two clock-advancing background writers (housekeeping; the Memory record), each ONE RPC.
    reevaluateWithdrawnHypothesisEvidence: async () => { await db(); analysis.advanceSameSp(); },
    readHimBrainContextMaterialization: async () => { await db(); return { code: 'NO_HIM_BRAIN_CONTEXT' }; },
    // CTKL-01 C-16: the ONE fenced Memory writer (0224 v2 over 0152): a stale attempt is OWNER_FENCED and writes nothing.
    evaluateAndWriteMemory: async (context: { sourceTurnId: string }, _content: string, attempt: number) => { await db(); await db();
      const written = ledger.writeMemory(context.sourceTurnId, attempt);
      if (written.outcome === 'OWNER_FENCED') return { decision: 'SKIP', reason: 'OWNER_FENCED', type: 'GOAL' };
      if (written.outcome === 'CREATED') analysis.advanceSameSp();
      return { decision: 'WRITE', type: 'GOAL', memoryId: written.memoryId!, evidenceId: `memory:${written.memoryId!}` }; },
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
      try { await provider(latencyMs, timeoutMs); } finally { await hold(); }
    };
    const authority = { authorize: async (event: { subject_user_id: string; subject_session_id: string; subject_turn_id: string }) => { await db(); await db(); await db(); return { outcome: 'AUTHORIZED', context: { userId: event.subject_user_id, sessionId: event.subject_session_id, sourceTurnId: event.subject_turn_id } }; } };
    const extraction = { extract: async (input: { currentTurn: { id: string } }) => {
      called('INTENT', input.currentTurn.id);
      try { await providerOf(latency('INTENT', input.currentTurn.id), DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS); } catch { throw new HypothesisIntentExtractionProviderError('TIMEOUT'); /* CTKL-01 Task 6 PO-A1: the real service re-throws a transport failure */ }
      return { status: 'AUTHORIZED', intent: { problem: { text: 'p', source: 'CURRENT_USER_TURN', sourceTurnId: input.currentTurn.id }, domain: 'GENERAL', scope: { kind: 'CONVERSATION_SESSION', sessionId: SESSION, serialized: `CONVERSATION_SESSION:${SESSION}` }, evidenceIds: [INTENT_EVIDENCE] } };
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
    // ONE ledger for every instance (it is PostgreSQL), each instance with its own permit-only gate; no session lease.
    const gate = new DatabasePostResponseBackgroundGate(UNGATED_BACKGROUND_PERMITS);
    const consumer = new PostResponseIntelligenceConsumerService(stream.consumer(`api-${index + 1}`, control), dispatcher, telemetry as never, gate, heldBy(readinessApi, hold));
    dispatchers.push(dispatcher); consumers.push(consumer);
    runs.push((consumer as unknown as { run(): Promise<void> }).run());
  }
  // The live turns: one completed turn every intervalMs (each completed exchange writes ONE outbox event, published once).
  for (let turn = 0; turn < scenario.turns; turn++) {
    const turnId = randomUUID(); turnIndex.set(turnId, turn);
    setTimeout(() => {
      stream.publish(turnId, envelope(turnId));
      // The exchange's semantic establishment (in a call the worker, kicked at EXCHANGE_CLOSED), one at a time per session.
      analysis.enqueue(() => { committedEstablishments++; });
    }, turn * scenario.intervalMs);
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
    maxCallsPerStageTurn: Math.max(0, ...providerCalls.values()),
    recoveries: ledger.reclaims, automaticRedrives: ledger.automaticRedrives, fencedRefusals: ledger.fenced.refused, memoriesWritten: ledger.memoriesWritten,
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
    analysis: { ...analysis.stats }, uncommittedEstablishments: scenario.turns - committedEstablishments, maxConcurrentUserDispatches,
    finishedInTurnOrder: finishOrder.every((turnId, i) => i === 0 || (turnIndex.get(turnId) ?? 0) > (turnIndex.get(finishOrder[i - 1]) ?? 0)),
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
  // CTKL-01 C-16: one Memory per turn, never duplicated.
  expect(result.memoriesWritten).toBe(LIVE_CALL.turns);
}
/** CTKL-01 C-16: every turn completes; each interrupted effect cost at most ONE bounded extra provider request; no duplicate knowledge. */
function expectRecoveredNoLoss(result: Result): void {
  expect(result.byOutcome).toEqual({ 'COMPLETED/COMPLETED/DONE': LIVE_CALL.turns });
  expect(result.lost).toBe(0);
  expect(result.unacked).toBe(0);
  expect(result.pendingAtEnd).toBe(0);
  expect(result.maxCallsPerStageTurn).toBeLessThanOrEqual(2);
  expect(result.duplicateProviderCalls).toBeLessThanOrEqual(result.recoveries);
  expect(result.memoriesWritten).toBe(LIVE_CALL.turns);
}

describe('CTKL-01 §8 - consecutive live turns through the real post-response consumer, gate and dispatcher (no session lease, Addendum D)', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.spyOn(Math, 'random').mockReturnValue(0.5); });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  it('models the exact stream calls the production consumer makes and the configured timeouts it is proving', () => {
    const source = readFileSync(join(__dirname, 'redis-post-response-consumer.ts'), 'utf8');
    expect(source).toContain(`async read(count=${STREAM_COUNT})`);
    expect(source).toContain(`{COUNT:count,BLOCK:${READ_BLOCK_MS}}`);
    expect(source).toContain(`xAutoClaim(this.stream,this.group,this.consumer,${XAUTOCLAIM_MIN_IDLE_MS},'0-0',{COUNT:${RECLAIM_COUNT}})`);
    // CTKL-01 F-7 as amended by the AEA (S1) and the measurement defect 1 fix: the consumer reads only what it can hold
    // (POST_RESPONSE_HOLD_LIMIT, at most POST_RESPONSE_USER_HOLD_LIMIT per user; it was 2 x POST_RESPONSE_CONCURRENCY); it
    // asked for ONE per read before. Every held entry is refreshed by the heartbeat.
    const consumerSource = readFileSync(join(__dirname, 'post-response-intelligence-consumer.service.ts'), 'utf8');
    expect(consumerSource).toContain('const read = await this.redis.read(room);');
    expect(consumerSource).toContain('private readonly capacity = postResponseHoldLimit();');
    expect(consumerSource).toContain('private readonly userHoldLimit = postResponseUserHoldLimit();');
    // CTKL-01 Addendum D: the consumer takes no session lease (the 0220 write lease guard is gone).
    expect(consumerSource).not.toMatch(/session[-_ ]write[-_ ]lease|withSessionWriteLease|SESSION_WRITE_LEASE_TRANSPORT/iu);
    expect(DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS).toBe(10_000);
    // The provider stages of ONE execution run strictly in sequence; their timeouts bound its provider time.
    const providerBound = (candidate: number) => DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS + DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS + DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS + candidate;
    // ISR-01 Stage 2 (P-1, Product Owner 2026-12-18): the capture timeout is 15 s (was 8 s), so the bound is 30 s / 35 s (was
    // 23 s / 28 s) and is NO LONGER below the XAUTOCLAIM idle time on its own. What keeps a live owner's entry from being
    // reclaimed mid-execution is the F-7 heartbeat (every held entry refreshed well inside the idle time), and what keeps a
    // reclaimed execution safe is the 0224 attempt fence - not the sum of the timeouts. ISR-01 Stage 5 (CA-S5-10): the capture
    // timeout is 25 s (a long message has much to say), so the bound is 40 s / 45 s, held by the same two mechanisms.
    expect(providerBound(5_000)).toBe(40_000);
    expect(providerBound(10_000)).toBe(45_000);
    expect(POST_RESPONSE_HEARTBEAT_MS * 2).toBeLessThan(XAUTOCLAIM_MIN_IDLE_MS);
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

  // RE-ANCHORED by CTKL-01 C-16: a timed-out candidate call is an interruption; the next delivery re-runs it ONCE through the
  // recovery slot. RE-ANCHORED by Task 6 OC (0230): a recovery that times out again is re-driven automatically by the next
  // delivery, at most twice (attempts 3 and 4), and at attempt 4 - where no delivery below 0022's ceiling remains - the
  // interruption ends the turn durably. The measured latency is deterministic per turn here (every request is slower than
  // the timeout), so the bound is what is visible: four requests per slow turn, never a fifth, then the same durable end
  // (knowledge lost). At 10 s nothing is interrupted.
  it('the measured GPT-6 Luna latencies: at 5 s the slower candidate calls are recovered, re-driven twice and then end durably (four requests, knowledge lost), at 10 s every turn completes', async () => {
    const at5 = await simulate('1 instance, live call, measured latencies, candidate timeout 5 s', { instances: 1, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 5_000, latency: measured });
    expect(at5.byOutcome).toEqual({ 'COMPLETED/COMPLETED/DONE': 2, 'QUARANTINED/INDETERMINATE_EFFECT/CANDIDATE_PROVIDER_RECOVERY_EXHAUSTED': 4 });
    expect(at5.maxCallsPerStageTurn).toBe(4);
    expect(at5.duplicateProviderCalls).toBe(4);
    expect(at5.recoveries).toBe(12);
    expect(at5.automaticRedrives).toBe(8);
    expect(at5.memoriesWritten).toBe(LIVE_CALL.turns);
    const at10 = await simulate('1 instance, live call, measured latencies, candidate timeout 10 s', { instances: 1, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: measured });
    expectNoLossNoOverlap(at10);
  });

  it('two API instances, live call: post-response takes no session lease and an entry in progress is never reclaimed', async () => {
    const result = await simulate('2 instances, live call, worst case, candidate timeout 10 s', { instances: 2, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000) });
    expectNoLossNoOverlap(result);
    expect(result.reclaimedWhileInFlight).toBe(0);
  });

  // CTKL-01 Addendum D (0222, replacing the AEA's write-lease test): post-response takes no session lease; its seven
  // clock-advancing writes interleave with the semantic establishment's items, and the establishment's commit refuses only
  // on a current_sp or identity move - so no post-response write ever causes a stale refusal or a paid re-evaluation, and
  // one user's executions still never overlap and finish in turn order - on one instance and across two. The COUNTERFACTUAL
  // (the v1 sequence check with no post-response lease) shows the false refusals the old rule would cause.
  it('Addendum D: post-response writes interleave with the establishment and cause no stale refusal; one user\'s turns run one at a time, in order', async () => {
    for (const instances of [1, 2]) {
      for (const liveCall of [true, false]) {
        const result = await simulate(`Addendum D ${instances} instance(s), ${liveCall ? 'live call' : 'text session'}, worst case, candidate timeout 10 s`, { instances, liveCall, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000) });
        expectNoLossNoOverlap(result);
        // Per completed execution here: housekeeping, Memory record, capture, persistence, confidence, final gap sync (the
        // update batch and its gap sync run only after an AUTHORIZED association; this model's association proposes nothing).
        expect(result.analysis.clockWrites).toBe(6 * LIVE_CALL.turns);
        expect(result.analysis.clockWritesDuringEstablishment).toBeGreaterThan(0);
        expect([result.analysis.staleFromPostResponse, result.analysis.genuineStale, result.analysis.paidReEvaluations, result.analysis.providerFreeUnits]).toEqual([0, 0, 0, 0]);
        expect(result.analysis.commits).toBe(LIVE_CALL.turns);
        expect(result.uncommittedEstablishments).toBe(0);
        expect(result.maxConcurrentUserDispatches).toBe(1);
        expect(result.finishedInTurnOrder).toBe(true);
      }
    }
    const counterfactual = await simulate('COUNTERFACTUAL: 1 instance, live call, v1 Same-SP sequence check without a post-response lease', { instances: 1, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000), commitRule: 'SAME_SP_SEQUENCE' });
    expectNoLossNoOverlap(counterfactual); // post-response itself is unaffected; the establishment pays
    expect(counterfactual.analysis.staleFromPostResponse).toBeGreaterThan(0);
    expect(counterfactual.analysis.genuineStale).toBe(0);
    expect(counterfactual.analysis.paidReEvaluations).toBeGreaterThan(0);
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
  // back nor acknowledges it from under its new owner. Fence 2 (the ledger owner fence, CTKL-01 C-16 / 0224): the reclaiming
  // delivery is the execution's new owner; it recovers the stalled execution's CLAIMED effect ONCE (one bounded extra
  // provider request) and completes the turn; the stalled worker's late completion is fenced. No effect is written twice.
  // (RE-ANCHORED by C-16: before it, the reclaiming delivery quarantined the turn - EFFECT_RECOVERY - and its knowledge was lost.)
  it('F-7 + C-16: a worker stalled past the window is legitimately reclaimed, fenced in Redis and in the ledger, and its turn is recovered with no duplicate knowledge', async () => {
    const result = await simulate('2 instances, text session, worst case, instance 1 stalls 90 s at 15 s', { instances: 2, liveCall: false, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000), events: [{ atMs: 15_000, instance: 1, kind: 'stall', forMs: 90_000 }] });
    expect(result.reclaimedWhileInFlight).toBe(1);
    expectRecoveredNoLoss(result);
    expect(result.recoveries).toBe(1);
    expect(result.duplicateProviderCalls).toBe(1);
    expect(result.fencedRefusals).toBeGreaterThanOrEqual(1);
    expect(result.touchRefused).toBeGreaterThanOrEqual(1);
    expect(result.ackRefused).toBe(1);
    expect(result.unacked).toBe(0);
    expect(result.pendingAtEnd).toBe(0);
  });

  // RE-ANCHORED by the CTKL-01 AEA (Product Owner decision of 2026-12-05): before it, the post-response delivery held the
  // 0191 session lease for its whole execution, so in a live call the stalled worker's lease DEFERRED the reclaiming
  // delivery until the stall ended, and the turn completed. Post-response no longer takes the session lease at all
  // (Addendum D, 0222: not even the short write lease the AEA first gave each clock-advancing write), so a live call's stall
  // is now fenced exactly like a text session's: in Redis (the late heartbeat and ACK refused) and in the ledger (the
  // reclaiming delivery quarantines the genuinely indeterminate CLAIMED effect). Nothing runs twice and nothing overlaps.
  it('F-7 + C-16: in a live call the same stall is fenced in Redis and in the ledger exactly as in a text session, and the turn is recovered', async () => {
    const result = await simulate('2 instances, live call, worst case, instance 1 stalls 90 s at 15 s', { instances: 2, liveCall: true, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000), events: [{ atMs: 15_000, instance: 1, kind: 'stall', forMs: 90_000 }] });
    expect(result.reclaimedWhileInFlight).toBe(1);
    expectRecoveredNoLoss(result);
    expect(result.recoveries).toBe(1);
    expect(result.duplicateProviderCalls).toBe(1);
    // The one overlap is the stalled worker's own dispatch beside the delivery that legitimately reclaimed it - fenced by
    // the ledger (the new owner recovers; the stalled dispatch's late claims and completions are refused), as in text.
    expect(result.overlappingDispatches).toBe(1);
    expect(result.ackRefused).toBe(1);
    expect(result.unacked).toBe(0);
    expect(result.pendingAtEnd).toBe(0);
  });

  // A consumer killed mid-dispatch sends no heartbeat: every entry it held is reclaimed after the unchanged 30 s window and
  // the ledger's existing recovery decides its one running turn. RE-ANCHORED by the CTKL-01 AEA (S1): a consumer now holds up
  // to POST_RESPONSE_HOLD_LIMIT entries, at most POST_RESPONSE_USER_HOLD_LIMIT per user (it read ONE at a time before), so a dead consumer can leave more than one held
  // entry - none of them started (one dispatch per user), each reclaimed after the window and run by the survivor.
  // RE-ANCHORED by CTKL-01 C-16: the dead worker's running turn is no longer quarantined (EFFECT_RECOVERY) - the survivor
  // recovers its interrupted effect once, with at most one bounded extra provider request, and every turn completes.
  it('F-7 + C-16: a consumer killed mid-dispatch is reclaimed after the window; the survivor recovers its turn and no entry is lost', async () => {
    const result = await simulate('2 instances, text session, worst case, instance 1 killed at 40 s', { instances: 2, liveCall: false, ...LIVE_CALL, candidateTimeoutMs: 10_000, latency: worstCase(10_000), events: [{ atMs: 40_000, instance: 1, kind: 'die' }] });
    expect(result.reclaims).toBeGreaterThanOrEqual(1);
    expect(result.reclaimedWhileInFlight).toBe(1); // the dead worker's dispatch never returns; nothing else it held had started
    expect(result.unacked).toBe(0);
    expect(result.pendingAtEnd).toBe(0);
    expectRecoveredNoLoss(result);
    expect(result.recoveries).toBeLessThanOrEqual(1);
  });
});
