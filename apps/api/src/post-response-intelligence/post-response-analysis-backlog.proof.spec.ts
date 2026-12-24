// CTKL-01 analysis-backlog INVESTIGATION (Product Owner, 2026-12-05): "where the approximately 15-second per-turn analysis
// time is spent; which operations depend on earlier ones; the serialization scope; whether unrelated users delay each
// other; whether an extended natural conversation produces an increasingly large backlog."
//
// MEASUREMENT PROOF ONLY - it changes no production code. It drives the REAL PostResponseIntelligenceDispatcherService (every
// stage, claim, budget and recovery branch), the REAL PostResponseIntelligenceConsumerService and the REAL
// DatabasePostResponseBackgroundGate, on jest's fake clock, over in-memory models of everything below them (no network, no
// provider, no database). Since the CTKL-01 Analysis Execution Architecture (Product Owner decision of 2026-12-05) the
// consumer runs bounded per-user lanes with readiness before acquire and the gate is the shared permit only; since
// Addendum D (migration 0222) post-response takes NO session lease at all and the analysis commits revalidate exactly their
// inputs - so the "today" / production scenarios below measure THAT architecture:
//   - provider stages answer after a latency taken from the MEASURED GPT-6 Luna synthetic latencies (record §17.8 / §8 sweep);
//   - every database round trip (PostgREST RPC / table read) costs DB_MS of fake time - a MODELLED cost, not a measurement;
//     the number of round trips per stage is COUNTED from the production code paths (see the inventory test);
//   - the Redis stream / consumer group (XREADGROUP COUNT n BLOCK 1000, XAUTOCLAIM 30 s) and the 0022 execution ledger are
//     the models of post-response-consecutive-turns.proof; the 0220 readiness read answers the frontier below and the
//     earliest earlier finalized turn of the user whose execution is absent or RUNNING;
//   - the Session Semantic Clock (current_sp, same_sp_event_sequence) per session and the world Thread identity version per
//     user: each of the seven clock-advancing post-response writes advances ONLY the Same-SP sequence (every call counts as
//     one advance - an upper bound), and an analysis commit moves current_sp (one SP per exchange - MODELLED);
//   - the live semantic establishment (segmentation -> focus -> thread -> continuity) is modelled as the thing that
//     establishes the source exchange's causal frontier (0072 post_response_source_causal_frontier_v1): for a TEXT turn it
//     runs inside the request AFTER the outbox event was committed (conversation.service.ts establishSemanticChain); for a
//     CALL exchange the call-analysis worker runs it under its claim-time session lease (0191, unchanged: one worker per
//     session, serial). It reads its context token when it starts and commits after its computation under the commit rule
//     in force: EXACT_INPUTS (0222, production: STALE only when current_sp or the identity version moved) or, as a labelled
//     COUNTERFACTUAL, SAME_SP_SEQUENCE (v1's rule: any Same-SP advance is STALE). A STALE refusal earns ONE paid
//     re-evaluation (segmentation reused: CU minus SEGMENTATION_MS); a second is a counted provider failure (R16), retried
//     after WORKER_RETRY_MS; the third provider failure commits PROVIDER_FREE (L5) - lost live knowledge (all MODELLED).
//   - `LaneConsumerModel` below is a TEST-LOCAL model of the candidate recommendation that preceded the AEA (ordered per
//     user, parallel across users, bounded, no readiness read). It is not production code and is not wired anywhere.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PostResponseIntelligenceConsumerService, withPostResponseAiUsageAttribution } from './post-response-intelligence-consumer.service';
import { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import { PostResponseProviderBudgetService } from './post-response-provider-budget.service';
import type { IntelligenceEffectState, PostResponseRedisConsumer, RedisRuntimeEventEntry } from './post-response-intelligence.types';
import { DatabasePostResponseBackgroundGate } from '../live-analysis/post-response-background-gate';
import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS } from '../hypothesis/hypothesis-candidate-generator-provider.config';
import { DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS } from '../hypothesis/hypothesis-intent-extraction-provider.config';
import { HypothesisIntentExtractionProviderError } from '../hypothesis/hypothesis-intent-extraction-provider.types';
import { DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS } from '../hypothesis/hypothesis-evidence-association-provider.config';
import { DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS } from '../personal-understanding/personal-understanding-capture-provider.config';

const XAUTOCLAIM_MIN_IDLE_MS = 30_000;
const STREAM_COUNT = 10;
/** The XAUTOCLAIM COUNT the production consumer uses NOW (10 before F-7, 1 with F-7; read from the source - F-7 is in flight). */
const RECLAIM_COUNT = Number(/xAutoClaim\([^)]*\{COUNT:(\d+)\}\)/u.exec(readFileSync(join(__dirname, 'redis-post-response-consumer.ts'), 'utf8'))?.[1] ?? 10);
const READ_BLOCK_MS = 1_000;
const SEGMENTATION_MS = 1_000; // the segmentation share a stale re-evaluation reuses (the low measured band - MODELLED)
const WORKER_RETRY_MS = 2_000; // the worker's retry after a counted provider failure (MODELLED)
const PUBLISHER_DELAY_MS = 500; // runtime-event.publisher.ts polls the outbox every 1 000 ms: mean 500 ms (MODELLED)
let DB_MS = 50; // MODELLED cost of one PostgREST round trip; reported at 20 and 50 ms

type Stage = 'UNDERSTANDING' | 'ASSOCIATION' | 'INTENT' | 'CANDIDATE';
type Profile = Record<Stage, readonly number[]>;
/** MEASURED (synthetic) GPT-6 Luna latencies, record §17.8 / the §8 sweep: low / high ends of each band (ms). */
const MEASURED_LOW: Profile = { UNDERSTANDING: [1_600], ASSOCIATION: [700], INTENT: [1_000], CANDIDATE: [3_100] };
const MEASURED_HIGH: Profile = { UNDERSTANDING: [3_100], ASSOCIATION: [800], INTENT: [1_000], CANDIDATE: [6_500] };
/** A turn-by-turn cycle across the measured bands (used for conversations). */
const MEASURED_CYCLE: Profile = { UNDERSTANDING: [1_600, 2_350, 3_100], ASSOCIATION: [700, 750, 800], INTENT: [1_000], CANDIDATE: [3_100, 4_800, 6_500, 3_967, 6_489, 5_987] };
/** The profile of post-response-consecutive-turns.proof (5c253d3b) that produced the reported 71 s: understanding,
 * association and intent were TYPICAL guesses (3 / 2 / 2 s), only the candidate values were measured. */
const PRIOR_PROOF_PROFILE: Profile = { UNDERSTANDING: [3_000], ASSOCIATION: [2_000], INTENT: [2_000], CANDIDATE: [3_967, 6_489, 5_987] };
/** Live semantic establishment per exchange, MEASURED per-call latencies (segmentation, focus, thread, continuity), one call
 * per layer, sequential (conversation-semantic-establishment.service.ts runEstablishment) + 6 DB round trips (MODELLED). */
const CU_LOW = 1_000 + 1_500 + 1_000 + 1_000;
const CU_HIGH = 1_700 + 5_400 + 2_100 + 1_400;
const CU_CYCLE = [CU_LOW, Math.round((CU_LOW + CU_HIGH) / 2), CU_HIGH];

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const pick = (list: readonly number[], index: number) => list[index % list.length];

// ---------------------------------------------------------------------------------------------------------------------
// Stage accounting: every fake records its database round trips and provider time against the stage it belongs to.
// ---------------------------------------------------------------------------------------------------------------------
interface StageCost { rt: number; dbMs: number; providerMs: number }
class Accounting {
  readonly stages = new Map<string, StageCost>();
  enabled = true;
  private cost(stage: string): StageCost { let c = this.stages.get(stage); if (!c) { c = { rt: 0, dbMs: 0, providerMs: 0 }; this.stages.set(stage, c); } return c; }
  /** `rt` sequential round trips. */
  async db(stage: string, rt = 1): Promise<void> { for (let i = 0; i < rt; i++) { if (this.enabled) { const c = this.cost(stage); c.rt++; c.dbMs += DB_MS; } await sleep(DB_MS); } }
  /** `rt` round trips issued with Promise.all, `depth` of them on the longest chain. */
  async dbParallel(stage: string, rt: number, depth: number): Promise<void> { if (this.enabled) { const c = this.cost(stage); c.rt += rt; c.dbMs += depth * DB_MS; } await sleep(depth * DB_MS); }
  async provider(stage: string, latencyMs: number, timeoutMs: number): Promise<boolean> {
    const spent = Math.min(latencyMs, timeoutMs); if (this.enabled) this.cost(stage).providerMs += spent; await sleep(spent); return latencyMs <= timeoutMs;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Redis stream + consumer group (as post-response-consecutive-turns.proof), with per-turn envelopes.
// ---------------------------------------------------------------------------------------------------------------------
interface TurnRecord { readonly turnId: string; readonly userId: string; readonly sessionId: string; readonly entryId: string; readonly publishedAt: number; ackedAt?: number; deliveries: number }
class FakeStream {
  readonly turns: TurnRecord[] = [];
  private readonly byEntry = new Map<string, TurnRecord>();
  private readonly envelopes = new Map<string, string>();
  private next = 0;
  private readonly pel = new Map<string, { owner: string; deliveredAt: number }>();
  private readonly waiters = new Set<() => void>();
  readonly stats = { reclaims: 0 };
  publish(turn: { turnId: string; userId: string; sessionId: string }, envelope: string): void {
    const entryId = `${this.turns.length + 1}-0`;
    const record: TurnRecord = { ...turn, entryId, publishedAt: Date.now(), deliveries: 0 };
    this.turns.push(record); this.byEntry.set(entryId, record); this.envelopes.set(entryId, envelope);
    for (const wake of [...this.waiters]) wake();
  }
  outstanding(): number { return this.turns.filter(turn => turn.ackedAt === undefined).length; }
  consumer(name: string): PostResponseRedisConsumer {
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
    return {
      enabled: true,
      connect: async () => { open = true; },
      read: async (count = STREAM_COUNT) => {
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const ready = take(count); if (ready.length > 0) return ready;
        await new Promise<void>((resolve, reject) => {
          const done = () => { clearTimeout(timer); this.waiters.delete(done); closers.delete(close); resolve(); };
          const close = () => { clearTimeout(timer); this.waiters.delete(done); closers.delete(close); reject(new Error('connection closed')); };
          const timer = setTimeout(done, READ_BLOCK_MS);
          this.waiters.add(done); closers.add(close);
        });
        return take(count);
      },
      reclaim: async () => {
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const claimed: RedisRuntimeEventEntry[] = [];
        for (const [entryId, entry] of [...this.pel.entries()].sort((a, b) => Number.parseInt(a[0], 10) - Number.parseInt(b[0], 10))) {
          if (claimed.length >= RECLAIM_COUNT) break;
          if (Date.now() - entry.deliveredAt < XAUTOCLAIM_MIN_IDLE_MS) continue;
          const record = this.byEntry.get(entryId)!;
          this.stats.reclaims++;
          this.pel.set(entryId, { owner: name, deliveredAt: Date.now() }); record.deliveries++;
          claimed.push({ id: entryId, envelope: this.envelopes.get(entryId)! });
        }
        return claimed;
      },
      // F-7 (in flight in this worktree): touch / ack only while this consumer owns the pending entry.
      touch: async (entryId: string) => {
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const entry = this.pel.get(entryId); if (!entry || entry.owner !== name) return false;
        entry.deliveredAt = Date.now(); return true;
      },
      ack: async (entryId: string) => {
        if (!open) throw new Error('REDIS_UNAVAILABLE');
        const entry = this.pel.get(entryId); if (!entry || entry.owner !== name) return false;
        this.pel.delete(entryId);
        const record = this.byEntry.get(entryId)!;
        if (record.ackedAt === undefined) record.ackedAt = Date.now();
        return true;
      },
      close: async () => { open = false; for (const close of [...closers]) close(); },
    };
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The 0022 execution ledger (and typed completions), in memory, recording when knowledge became durable.
// ---------------------------------------------------------------------------------------------------------------------
interface Execution { id: string; turnId: string; sessionId: string; state: 'RUNNING' | 'COMPLETED' | 'SKIPPED' | 'QUARANTINED' | 'FAILED'; attempt_count: number; outcome?: string; stage?: string; effects: Map<string, IntelligenceEffectState>; memoryAt?: number; readingsAt?: number; finishedAt?: number }
class FakeLedger {
  readonly byTurn = new Map<string, Execution>();
  private readonly byId = new Map<string, Execution>();
  /** CTKL-01 Addendum D: `onClockWrite` records one Same-SP advance of the execution's session (no lease is taken). */
  constructor(private readonly acct: Accounting, private readonly onClockWrite: (sessionId: string) => void = () => undefined) {}
  private rpc<T>(stage: string, work: () => T): Promise<T> { return this.acct.db(stage).then(work); }
  private write<T>(stage: string, id: string, work: () => T): Promise<T> { return this.acct.db(stage).then(() => { const execution = this.byId.get(id); if (execution) this.onClockWrite(execution.sessionId); return work(); }); }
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
  private static readonly CLAIM_STAGE: Record<string, string> = { MEMORY_WRITE: '06 memory write', UNDERSTANDING_CAPTURE_PROVIDER: '07 understanding capture', ASSOCIATION_PROVIDER: '08 association', INTENT_PROVIDER: '10 intent', CANDIDATE_PROVIDER: '12 candidate generation', HYPOTHESIS_PERSISTENCE: '13 persistence' };
  readonly repository = {
    acquire: (input: { id: string; sourceTurnId: string; userId: string; sessionId: string; eventId: string; processingPath: 'FAST' | 'DEEP' | null; safetyDisposition: string | null }) => this.rpc('01 acquire + effects', () => {
      let execution = this.byTurn.get(input.sourceTurnId);
      if (!execution) { execution = { id: input.id, turnId: input.sourceTurnId, sessionId: input.sessionId, state: 'RUNNING', attempt_count: 1, effects: new Map() }; this.byTurn.set(input.sourceTurnId, execution); this.byId.set(input.id, execution); }
      else if (execution.state === 'RUNNING' && execution.id !== input.id) execution.attempt_count = Math.min(execution.attempt_count + 1, 5);
      return { id: execution.id, event_id: input.eventId, user_id: input.userId, session_id: input.sessionId, source_turn_id: input.sourceTurnId, event_version: '2.0', processing_path: input.processingPath, safety_disposition: input.safetyDisposition, state: execution.state, attempt_count: execution.attempt_count };
    }),
    effects: (id: string) => this.rpc('01 acquire + effects', () => [...(this.byId.get(id)?.effects.values() ?? [])].sort((a, b) => a.effect_key.localeCompare(b.effect_key))),
    claim: (id: string, key: string) => this.rpc(FakeLedger.CLAIM_STAGE[key] ?? key, () => {
      const execution = this.running(id); if (!execution || execution.effects.has(key)) return false;
      execution.effects.set(key, { effect_key: key, state: 'CLAIMED', result_code: null, result_reference: null, result_payload: null } as never); return true;
    }),
    completeMemory: (id: string, result: { decision: string; evidenceId?: string }) => this.rpc('06 memory write', () => {
      const ok = result.decision === 'SKIP' ? this.complete(id, 'MEMORY_WRITE', 'NO_FRESH_EVIDENCE') : this.complete(id, 'MEMORY_WRITE', 'FRESH_EVIDENCE_CREATED', null, result.evidenceId ?? null);
      if (ok) this.byId.get(id)!.memoryAt = Date.now(); return ok;
    }),
    // CTKL-01 Addendum D: the five clock-advancing repository writes are plain RPCs that advance the Same-SP sequence.
    completeUnderstandingCapture: (id: string) => this.write('07 understanding capture', id, () => this.complete(id, 'UNDERSTANDING_CAPTURE_PROVIDER', 'NO_UNDERSTANDING_RECORDED') ? 'COMPLETED' : 'NO_OP'),
    completeAssociation: (id: string, result: { code: string }) => this.rpc('08 association', () => this.complete(id, 'ASSOCIATION_PROVIDER', result.code)),
    completeIntent: (id: string, result: { status: string; intent?: unknown }) => this.rpc('10 intent', () => this.complete(id, 'INTENT_PROVIDER', result.status === 'AUTHORIZED' ? 'INTENT_AUTHORIZED' : 'INTENT_NOT_AUTHORIZED', result.intent ?? null)),
    buildSubjectGroundingUniverse: (id: string) => this.rpc('11 HIM read + grounding universe', () => frontier.established(this.byId.get(id)!.turnId)
      ? { status: 'ESTABLISHED', universe: { executionId: id, frontierSp: null, entries: [] } }
      : { status: 'SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED' }),
    completeCandidateProvider: (id: string, plan: { code: string }) => this.rpc('12 candidate generation', () => this.complete(id, 'CANDIDATE_PROVIDER', plan.code)),
    persistHypothesisGeneration: (id: string) => this.write('13 persistence', id, () => { const ok = this.complete(id, 'HYPOTHESIS_PERSISTENCE', 'HYPOTHESES_PERSISTED', []); if (ok) this.byId.get(id)!.readingsAt = Date.now(); return ok; }),
    executeHypothesisUpdateBatch: (id: string) => this.write('09 update batch + gap sync', id, () => false),
    executeConfidenceBatch: (id: string) => this.write('14 confidence + gap sync + finish', id, () => this.insertCompleted(id, 'CONFIDENCE_BATCH', 'NO_CONFIDENCE_TARGETS') ? 'COMPLETED' : 'NO_OP'),
    completeHimBrainContextMaterialization: (id: string) => this.rpc('05 brain context', () => this.insertCompleted(id, 'HIM_BRAIN_CONTEXT_MATERIALIZATION', 'NO_HIM_BRAIN_CONTEXT') ? 'COMPLETED' : 'NO_OP'),
    syncInformationGaps: (id: string) => this.write('14 confidence + gap sync + finish', id, () => ({ status: 'NO_INFORMATION_GAPS', gaps: [] })),
    finish: (id: string, state: Execution['state'], outcome: string, stage: string) => this.rpc('14 confidence + gap sync + finish', () => {
      const execution = this.running(id); if (!execution) return false;
      execution.state = state; execution.outcome = outcome; execution.stage = stage; execution.finishedAt = Date.now(); return true;
    }),
  };
}

/** The source exchange's causal frontier (0072): established when the live semantic establishment of that turn commits. */
const frontier = {
  at: new Map<string, number>(),
  established(turnId: string): boolean { const at = this.at.get(turnId); return at === undefined || at <= Date.now(); },
};

/** The analysis commit rule: 0222's exact inputs (production), or v1's Same-SP sequence check (a labelled COUNTERFACTUAL). */
type CommitRule = 'EXACT_INPUTS' | 'SAME_SP_SEQUENCE';
interface AnalysisStats {
  /** Same-SP advances by the seven post-response writes, and how many of them landed while a worker item was in progress. */
  clockWrites: number; clockWritesDuringWorkerItem: number;
  /** STALE refusals caused ONLY by post-response Same-SP advances (false conflicts) / by a genuine current_sp or identity move. */
  staleFromPostResponse: number; genuineStale: number;
  /** Paid establishment work beyond the first evaluation: stale re-evaluations and re-runs after a counted provider failure. */
  paidReEvaluations: number; providerFailures: number; providerFreeUnits: number; commits: number;
}
/**
 * CTKL-01 Addendum D: the Session Semantic Clock per session, the world Thread identity version per user, and the live
 * semantic establishment that commits against them. Post-response takes no lease: its writes only advance the Same-SP
 * sequence; an establishment reads its token when it starts and commits after its computation under `rule`.
 */
class AnalysisModel {
  readonly stats: AnalysisStats = { clockWrites: 0, clockWritesDuringWorkerItem: 0, staleFromPostResponse: 0, genuineStale: 0, paidReEvaluations: 0, providerFailures: 0, providerFreeUnits: 0, commits: 0 };
  private readonly clocks = new Map<string, { sp: number; seq: number }>();
  private readonly identity = new Map<string, number>();
  private readonly workerItems = new Set<string>();
  constructor(private readonly rule: CommitRule) {}
  private clock(session: string) { let c = this.clocks.get(session); if (!c) { c = { sp: 0, seq: 0 }; this.clocks.set(session, c); } return c; }
  /** One clock-advancing post-response write (0072 reserve_session_same_sp_event_v1: the Same-SP sequence only). */
  advanceSameSp(session: string): void { this.clock(session).seq++; this.stats.clockWrites++; if (this.workerItems.has(session)) this.stats.clockWritesDuringWorkerItem++; }
  /** The call-analysis worker's item (its claim-time session lease is held for the whole item; nobody else takes it). */
  async workerItem(session: string, user: string, cuMs: number): Promise<void> {
    this.workerItems.add(session);
    try { await this.establish(session, user, cuMs); } finally { this.workerItems.delete(session); }
  }
  /** Token read -> computation -> commit, with R16's one shared re-evaluation and L5's three paid attempts. */
  async establish(session: string, user: string, cuMs: number): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      let token = { ...this.clock(session), identity: this.identity.get(user) ?? 0 };
      let computeMs = cuMs + 6 * DB_MS;
      let retriesLeft = 1;
      for (;;) {
        await sleep(computeMs);
        const now = this.clock(session);
        const inputsMoved = now.sp !== token.sp || (this.identity.get(user) ?? 0) !== token.identity;
        const sequenceMoved = now.seq !== token.seq;
        if (!inputsMoved && !(this.rule === 'SAME_SP_SEQUENCE' && sequenceMoved)) { now.sp++; now.seq = 0; this.stats.commits++; return; }
        if (inputsMoved) this.stats.genuineStale++; else this.stats.staleFromPostResponse++;
        if (retriesLeft === 0) break;
        retriesLeft--; this.stats.paidReEvaluations++;
        token = { ...this.clock(session), identity: this.identity.get(user) ?? 0 };
        computeMs = Math.max(0, cuMs - SEGMENTATION_MS) + 2 * DB_MS;
      }
      this.stats.providerFailures++;
      if (attempt >= 3) { const now = this.clock(session); now.sp++; now.seq = 0; this.stats.providerFreeUnits++; this.stats.commits++; return; }
      this.stats.paidReEvaluations++;
      await sleep(WORKER_RETRY_MS);
    }
  }
}

/** One permit round trip to acquire and one to release (server_acquire/release_background_permit_v1); capacity never binds here. */
function countedPermits(acct: Accounting): BackgroundPermitGate {
  return { acquire: async () => { await acct.db('00 gate (permit)'); return { waitedMs: 0, release: async () => { await acct.db('00 gate (permit)'); } }; } };
}

const envelopeOf = (turn: { turnId: string; userId: string; sessionId: string }) => JSON.stringify({
  event_id: randomUUID(), event_type: 'ConversationTurnCompleted', event_version: '2.0', occurred_at: new Date().toISOString(), producer: 'conversation-service',
  subject_user_id: turn.userId, subject_session_id: turn.sessionId, subject_turn_id: turn.turnId, correlation_id: null, causation_id: null, classification: 'SENSITIVE',
  schema_ref: 'qandeel.runtime.conversation-turn-completed.v2',
  payload: { user_id: turn.userId, session_id: turn.sessionId, source_turn_id: turn.turnId, terminal_status: 'COMPLETED', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT', orchestration_id: null, safety_disposition: 'ALLOW' },
  contains_content: false, retention_class: 'OPERATIONAL_EVENT_V1',
});

/**
 * The REAL dispatcher over fakes whose database round trips follow the production code (counted in the inventory test):
 *   authority.authorize            findSession + findSourceTurn + findCompletedAssistant          (3)
 *   readCanonicalSourceTurn         1;  reevaluateWithdrawnHypothesisEvidence 1
 *   brain context                   background_read_him_brain_context_source_v1 1 (+ ledger completion 1)
 *   evaluateAndWriteMemory (WRITE)  readTurnVoiceProvenance + listActiveMemories + recordMemory   (3)
 *   understanding.prepare           voice + listUnindexedMemories + listActiveMemories + listKnownMemories + listRecentTurns (5)
 *   association.prepare             Promise.all(listEligibleEvidence, listReliableActiveHypotheses[list+reliance], listSessionContextReadingIds) 4 RT, depth 2
 *   association.proposeAndAuthorize provider, then authorize reread (3), then the same Promise.all (4 RT, depth 2)
 *   eligibility                     readTurnIsMemoryCommand 1 + listEligibleEvidence 1 + readTurnVoiceProvenance 1
 *   HIM read                        background_read_him_conversation_snapshot_v1 1 (+ grounding universe 1)
 *   generateHypothesisCandidatePlan listEligibleEvidence 1 + listReliableActiveHypotheses 2, then the provider
 */
function buildDispatcher(acct: Accounting, ledger: FakeLedger, profileOf: (turnId: string) => { profile: Profile; index: number }, onClockWrite: (sessionId: string) => void = () => undefined) {
  const latency = (stage: Stage, turnId: string) => { const { profile, index } = profileOf(turnId); return pick(profile[stage], index); };
  const authority = { authorize: async (event: { subject_user_id: string; subject_session_id: string; subject_turn_id: string }, stage = '02 authority + canonical reread') => { await acct.db(stage, 3); return { outcome: 'AUTHORIZED', context: { userId: event.subject_user_id, sessionId: event.subject_session_id, sourceTurnId: event.subject_turn_id } }; } };
  const enrichment = {
    readCanonicalSourceTurn: async (context: { sourceTurnId: string; sessionId: string }) => { await acct.db('02 authority + canonical reread'); return { id: context.sourceTurnId, session_id: context.sessionId, role: 'USER', status: 'COMPLETED', source_turn_id: null, content: 'I keep postponing the thing that matters most to me.', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT' }; },
    // CTKL-01 Addendum D: the two clock-advancing background writers, no lease. The housekeeping finds no work here, so it
    // advances no clock (0220); the Memory record advances the Same-SP sequence once.
    reevaluateWithdrawnHypothesisEvidence: async () => { await acct.db('03 withdrawn-evidence housekeeping'); return 0; },
    readHimBrainContextMaterialization: async () => { await acct.db('05 brain context'); return { code: 'NO_HIM_BRAIN_CONTEXT' }; },
    evaluateAndWriteMemory: async (context: { sessionId: string }) => { await acct.db('06 memory write', 3); onClockWrite(context.sessionId); return { decision: 'WRITE', type: 'GOAL', memoryId: randomUUID(), evidenceId: `memory:${randomUUID()}` }; },
    readTurnIsMemoryCommand: async () => { await acct.db('09b eligibility'); return false; },
    evaluateGenerationEligibility: async () => { await acct.db('09b eligibility'); return { eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' }, triggerClassification: { status: 'TRIGGERED', reason: 'MODEL_JUDGED' }, eligibleEvidence: [] }; },
    readTurnVoiceProvenance: async () => { await acct.db('09b eligibility'); return { asrConfidenceBand: 'HIGH' }; },
    readHimHypothesisGenerationContext: async () => { await acct.db('11 HIM read + grounding universe'); return { contractVersion: 1, source: 'HIM_STRUCTURED_STATE', contextKind: 'CONVERSATION_SESSION', metrics: [] }; },
    generateHypothesisCandidatePlan: async (context: { sourceTurnId: string }) => {
      await acct.db('12 candidate generation', 3);
      const ok = await acct.provider('12 candidate generation', latency('CANDIDATE', context.sourceTurnId), DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS);
      if (!ok) throw Object.assign(new Error('TIMEOUT'), { code: 'TIMEOUT' });
      return { code: 'NO_ACCEPTED_CANDIDATES' };
    },
  };
  const extraction = { extract: async (input: { currentTurn: { id: string; sessionId: string } }) => {
    if (!await acct.provider('10 intent', latency('INTENT', input.currentTurn.id), DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS)) throw new HypothesisIntentExtractionProviderError('TIMEOUT'); /* CTKL-01 Task 6 PO-A1: the real service re-throws a transport failure */
    const sessionId = input.currentTurn.sessionId;
    // A canonical intent the durable recovery accepts (a redelivery recovers it with zero provider calls).
    return { status: 'AUTHORIZED', intent: { problem: { text: 'p', source: 'CURRENT_USER_TURN', sourceTurnId: input.currentTurn.id }, domain: 'GENERAL', scope: { kind: 'CONVERSATION_SESSION', sessionId, serialized: `CONVERSATION_SESSION:${sessionId}` }, evidenceIds: [`memory:${randomUUID()}`] } };
  } };
  const assembler = { assemble: () => ({ status: 'READY', request: { problem: 'p', domain: 'GENERAL', scope: 'CONVERSATION_SESSION:x', evidenceIds: [] } }) };
  const association = {
    prepare: async () => { await acct.dbParallel('08 association', 4, 2); return { status: 'PREPARED', snapshot: {} }; },
    proposeAndAuthorize: async (event: { subject_turn_id: string; subject_user_id: string; subject_session_id: string }) => {
      await acct.provider('08 association', latency('ASSOCIATION', event.subject_turn_id), DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS);
      await authority.authorize(event, '08 association');
      await acct.dbParallel('08 association', 4, 2);
      return { status: 'NO_ASSOCIATION' };
    },
  };
  const understanding = {
    prepare: async (context: { sourceTurnId: string }) => { await acct.db('07 understanding capture', 5); return { turnId: context.sourceTurnId, voiceBand: 'HIGH' }; },
    propose: async (plan: { turnId: string }) => { await acct.provider('07 understanding capture', latency('UNDERSTANDING', plan.turnId), DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS); return { items: [], index: [], corrections: [], reaffirmed: [], ended: [], forget: [] }; },
    withoutOtherPeople: (command: unknown) => command,
  };
  const generator = { generate: async () => [] };
  return new PostResponseIntelligenceDispatcherService(ledger.repository as never, authority as never, enrichment as never, extraction as never, assembler as never, generator as never, association as never, new PostResponseProviderBudgetService(), undefined, understanding as never);
}

// ---------------------------------------------------------------------------------------------------------------------
// TEST-LOCAL model of a candidate recommendation: one ordered lane per USER, at most `capacity` lanes running at once,
// the same gate and the same dispatcher; a not-yet-terminal execution is retried IN ITS LANE (in order) with a bounded
// backoff instead of waiting for the 30 s XAUTOCLAIM. NOT production code.
// ---------------------------------------------------------------------------------------------------------------------
const LANE_RETRY_BACKOFF_MS = [2_000, 4_000, 8_000, 16_000];
class LaneConsumerModel {
  private stopped = false;
  private readonly known = new Set<string>();
  private readonly lanes = new Map<string, { queue: RedisRuntimeEventEntry[]; running: boolean }>();
  private active = 0;
  maxActive = 0;
  constructor(private readonly redis: PostResponseRedisConsumer, private readonly dispatcher: PostResponseIntelligenceDispatcherService, private readonly gate: DatabasePostResponseBackgroundGate, private readonly capacity: number) {}
  async run(): Promise<void> {
    await this.redis.connect();
    while (!this.stopped) {
      try {
        const entries = [...await this.redis.reclaim(), ...await this.redis.read()];
        for (const entry of entries) {
          if (this.known.has(entry.id)) continue; // a self-reclaim of an entry already queued in this process
          this.known.add(entry.id);
          const key = (JSON.parse(entry.envelope) as { subject_user_id: string }).subject_user_id;
          let lane = this.lanes.get(key); if (!lane) { lane = { queue: [], running: false }; this.lanes.set(key, lane); }
          lane.queue.push(entry);
        }
        this.pump();
      } catch { if (!this.stopped) await sleep(1_000); }
    }
  }
  stop(): Promise<void> { this.stopped = true; return this.redis.close(); }
  private pump(): void {
    // Nothing starts after stop: a stopped drain's finally calls pump, and pump would start the same non-empty lane again,
    // synchronously, forever (the RangeError in a PromiseRejectCallback at teardown of the first harness).
    if (this.stopped) return;
    for (const lane of this.lanes.values()) {
      if (this.active >= this.capacity) return;
      if (lane.running || lane.queue.length === 0) continue;
      lane.running = true; this.active++; this.maxActive = Math.max(this.maxActive, this.active);
      void this.drain(lane);
    }
  }
  private async drain(lane: { queue: RedisRuntimeEventEntry[]; running: boolean }): Promise<void> {
    let retries = 0;
    try {
      while (lane.queue.length > 0 && !this.stopped) {
        const entry = lane.queue[0];
        const entered = await this.gate.enter(entry.envelope);
        if (!entered) { await sleep(1_000); continue; }
        let terminal = false;
        try { terminal = await withPostResponseAiUsageAttribution(entry.envelope, () => this.dispatcher.dispatch(entry.envelope)); } catch { terminal = false; } finally { await entered.release(); }
        // A drain that finishes its dispatch after stop leaves the entry unacknowledged (the stream is closed): the next
        // consumer reclaims it, as for production.
        if (this.stopped) break;
        if (terminal) { await this.redis.ack(entry.id); lane.queue.shift(); this.known.delete(entry.id); retries = 0; }
        else { await sleep(LANE_RETRY_BACKOFF_MS[Math.min(retries, LANE_RETRY_BACKOFF_MS.length - 1)]); retries++; }
      }
    } finally { lane.running = false; this.active--; this.pump(); }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The simulation.
// ---------------------------------------------------------------------------------------------------------------------
interface SessionPlan {
  readonly label: string;
  readonly liveCall: boolean;
  /** Turn-end times (ms from start): a text turn's finalization, or a call exchange's close. */
  readonly turnEnds: readonly number[];
  readonly profile: Profile;
  /** Live semantic establishment duration per turn (cycled); 0 = frontier immediately established. */
  readonly cuMs: readonly number[];
}
interface Simulation {
  readonly consumer: 'PRODUCTION' | { readonly lanes: number };
  readonly instances: number;
  readonly sessions: readonly SessionPlan[];
  readonly horizonMs: number;
  /** The analysis commit rule (default EXACT_INPUTS = 0222, production); SAME_SP_SEQUENCE is v1's rule, a labelled COUNTERFACTUAL. */
  readonly commitRule?: CommitRule;
}
interface TurnOutcome { readonly session: string; readonly index: number; readonly publishedAt: number; readonly lagMs: number; readonly deliveries: number; readonly state: string; readonly memoryAt?: number; readonly readingsAt?: number; readonly liveLayerDelayMs: number }
interface SimResult {
  readonly turns: TurnOutcome[];
  readonly bySession: Record<string, { turns: number; maxLagMs: number; meanLagMs: number; p50LagMs: number; lastLagMs: number; redelivered: number; notCompleted: number; maxStaleTurnsAtReply: number; meanStaleTurnsAtReply: number; maxLiveLayerDelayMs: number; states: Record<string, number> }>;
  readonly backlog: { maxOutstanding: number; series: number[]; drainAfterLastTurnMs: number };
  readonly deferredByGate: number;
  /** CTKL-01 Addendum D: the analysis commits (stale refusals by cause, paid re-evaluations, provider-free units). */
  readonly analysis: AnalysisStats;
}

async function simulate(sim: Simulation): Promise<SimResult> {
  const acct = new Accounting(); acct.enabled = false;
  frontier.at.clear();
  const stream = new FakeStream();
  const analysis = new AnalysisModel(sim.commitRule ?? 'EXACT_INPUTS');
  const ledger = new FakeLedger(acct, session => analysis.advanceSameSp(session));
  const turnInfo = new Map<string, { profile: Profile; index: number; end: number; cu: number }>();
  const startedAt = Date.now();
  // CTKL-01 AEA: the 0220 readiness read. Turns of one user in turn order, registered at their finalization.
  const finalized: Array<{ turnId: string; userId: string }> = [];
  const readinessApi = { readiness: async (userId: string, _sessionId: string, turnId: string) => {
    await acct.db('00c readiness');
    const own = finalized.filter(turn => turn.userId === userId);
    const index = own.findIndex(turn => turn.turnId === turnId);
    const pending = own.slice(0, Math.max(0, index)).find(turn => { const execution = ledger.byTurn.get(turn.turnId); return !execution || execution.state === 'RUNNING'; });
    return { frontier: frontier.established(turnId) ? 'ESTABLISHED' as const : 'NOT_ESTABLISHED' as const, pendingPredecessorTurnId: pending?.turnId ?? null };
  } };
  const sessionIds = sim.sessions.map(() => ({ userId: randomUUID(), sessionId: randomUUID() }));
  let deferredByGate = 0;
  const telemetry = { recordPostResponseDispatch: (operation: string, outcome: string) => { if (operation === 'event' && outcome === 'deferred') deferredByGate++; },
    // CTKL-01 AEA Addendum A-7: the readiness-wait histogram (not measured here).
    recordPostResponseReadinessWait: () => undefined };
  const stops: Array<() => Promise<void>> = [];
  const runs: Promise<void>[] = [];
  for (let n = 0; n < sim.instances; n++) {
    const dispatcher = buildDispatcher(acct, ledger, turnId => turnInfo.get(turnId)!, session => analysis.advanceSameSp(session));
    const gate = new DatabasePostResponseBackgroundGate(countedPermits(acct));
    const redis = stream.consumer(`api-${n + 1}`);
    if (sim.consumer === 'PRODUCTION') {
      const consumer = new PostResponseIntelligenceConsumerService(redis, dispatcher, telemetry as never, gate, readinessApi);
      runs.push((consumer as unknown as { run(): Promise<void> }).run()); stops.push(() => consumer.onModuleDestroy());
    } else {
      const lanes = new LaneConsumerModel(redis, dispatcher, gate, sim.consumer.lanes);
      runs.push(lanes.run()); stops.push(() => lanes.stop());
    }
  }
  // The live layer and the outbox publisher, per turn.
  // One serial drain per session (the worker's order), as an explicit queue: chaining every item onto the previous
  // promise built a chain as long as the backlog, and a diverging run overflowed the stack when it settled at teardown
  // (`RangeError: Maximum call stack size exceeded` in a PromiseRejectCallback). The drain also stops with the run.
  const workerQueues = new Map<string, { jobs: Array<() => Promise<void>>; draining: boolean }>();
  let simulationStopped = false;
  const enqueueWorker = (sessionId: string, job: () => Promise<void>): void => {
    const queue = workerQueues.get(sessionId) ?? { jobs: [], draining: false };
    workerQueues.set(sessionId, queue);
    queue.jobs.push(job);
    if (queue.draining) return;
    queue.draining = true;
    void (async () => {
      try { while (queue.jobs.length > 0 && !simulationStopped) await queue.jobs.shift()!(); }
      finally { queue.draining = false; }
    })();
  };
  sim.sessions.forEach((plan, s) => {
    const ids = sessionIds[s];
    plan.turnEnds.forEach((end, index) => {
      const turnId = randomUUID();
      const cu = pick(plan.cuMs, index);
      turnInfo.set(turnId, { profile: plan.profile, index, end, cu });
      const turn = { turnId, ...ids };
      if (cu > 0) frontier.at.set(turnId, Number.POSITIVE_INFINITY);
      setTimeout(() => {
        finalized.push({ turnId, userId: ids.userId });
        if (cu > 0 && !plan.liveCall) {
          // TEXT: the outbox event is committed at finalization, BEFORE the request runs the semantic establishment (its
          // commit under the rule in force; a refusal's bounded retries continue in the durable recovery, 0221 - MODELLED).
          // A session's exchanges are established one at a time, in order (0210's one analysis order per session) - MODELLED.
          enqueueWorker(ids.sessionId, async () => {
            if (simulationStopped) return;
            await analysis.establish(ids.sessionId, ids.userId, cu);
            frontier.at.set(turnId, Date.now());
          });
        } else if (cu > 0) {
          // CALL: the call-analysis worker (kicked at EXCHANGE_CLOSED; one session drains serially) takes the item under its
          // claim-time session lease (0191, unchanged; post-response never takes it, so the claim is never BUSY here), reads its
          // token, computes, and commits under the rule in force - while post-response writes interleave freely.
          enqueueWorker(ids.sessionId, async () => {
            if (simulationStopped) return;
            await analysis.workerItem(ids.sessionId, ids.userId, cu);
            frontier.at.set(turnId, Date.now());
          });
        }
        setTimeout(() => stream.publish(turn, envelopeOf(turn)), PUBLISHER_DELAY_MS);
      }, end);
    });
  });
  const series: number[] = [];
  const sampler = setInterval(() => series.push(stream.outstanding()), 10_000);
  await jest.advanceTimersByTimeAsync(sim.horizonMs);
  clearInterval(sampler);
  const stopping = stops.map(stop => stop().catch(() => undefined));
  const stopped = Promise.all([...runs, ...stopping]);
  await jest.advanceTimersByTimeAsync(120_000);
  simulationStopped = true;
  await stopped;

  const sessionOf = new Map<string, number>(); sessionIds.forEach((ids, i) => sessionOf.set(ids.sessionId, i));
  const outcomes: TurnOutcome[] = stream.turns.map(turn => {
    const execution = ledger.byTurn.get(turn.turnId);
    return { session: sim.sessions[sessionOf.get(turn.sessionId)!].label, index: turnInfo.get(turn.turnId)!.index, publishedAt: turn.publishedAt, lagMs: (turn.ackedAt ?? Number.POSITIVE_INFINITY) - turn.publishedAt, deliveries: turn.deliveries, state: execution ? `${execution.state}/${execution.stage ?? '-'}` : 'NONE', memoryAt: execution?.memoryAt, readingsAt: execution?.readingsAt,
      // How late the LIVE layer (the call-analysis worker's commit = the live map's semantics) was versus running at once.
      liveLayerDelayMs: (() => { const info = turnInfo.get(turn.turnId)!; const at = frontier.at.get(turn.turnId); return info.cu > 0 && at !== undefined ? at - (startedAt + info.end + info.cu + 6 * DB_MS) : 0; })() };
  });
  const bySession: SimResult['bySession'] = {};
  for (const plan of sim.sessions) {
    const own = outcomes.filter(o => o.session === plan.label).sort((a, b) => a.index - b.index);
    const lags = own.map(o => o.lagMs).sort((a, b) => a - b);
    // Knowledge staleness at the NEXT reply: when turn k's reply context is read (~ its publish time minus 2 s of reply
    // generation), how many EARLIER turns of this conversation still have no persisted Readings (MODELLED read instant).
    const stale = own.map(o => own.filter(p => p.index < o.index && (p.readingsAt ?? Number.POSITIVE_INFINITY) > o.publishedAt - PUBLISHER_DELAY_MS - 2_000).length);
    bySession[plan.label] = {
      turns: own.length, maxLagMs: lags[lags.length - 1], meanLagMs: Math.round(lags.reduce((a, b) => a + b, 0) / lags.length), p50LagMs: lags[Math.floor(lags.length / 2)],
      lastLagMs: own[own.length - 1].lagMs, redelivered: own.filter(o => o.deliveries > 1).length, notCompleted: own.filter(o => !o.state.startsWith('COMPLETED')).length,
      maxLiveLayerDelayMs: Math.max(...own.map(o => o.liveLayerDelayMs)), states: own.reduce<Record<string, number>>((acc, o) => { acc[o.state] = (acc[o.state] ?? 0) + 1; return acc; }, {}),
      maxStaleTurnsAtReply: Math.max(...stale), meanStaleTurnsAtReply: Math.round((stale.reduce((a, b) => a + b, 0) / stale.length) * 100) / 100,
    };
  }
  const lastPublish = Math.max(...outcomes.map(o => o.publishedAt));
  const lastAck = Math.max(...stream.turns.map(t => t.ackedAt ?? Number.POSITIVE_INFINITY));
  return { turns: outcomes, bySession, backlog: { maxOutstanding: Math.max(0, ...series), series, drainAfterLastTurnMs: lastAck - lastPublish }, deferredByGate, analysis: { ...analysis.stats } };
}

const report = (label: string, value: unknown) => process.stdout.write(`[CTKL-01 backlog investigation] ${label} ${JSON.stringify(value)}\n`);
function seeded(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296; }; }
/** A natural conversation: 8-20 s between turn ends (reply playout + the person's next turn), and every ~8th turn a burst
 * of three quick exchanges 3 s apart. MODELLED arrival process. */
function naturalTurnEnds(durationMs: number, seed: number, startMs = 0): number[] {
  const random = seeded(seed); const ends: number[] = []; let t = startMs + 1_000; let k = 0;
  while (t < startMs + durationMs) { ends.push(t); k++; t += k % 8 === 0 ? 3_000 : 8_000 + Math.round(random() * 12_000); if (k % 8 === 1 && ends.length > 1) { ends.push(t); t += 3_000; } }
  return ends;
}
const sec = (ms: number) => Math.round(ms / 100) / 10;

describe('CTKL-01 - analysis backlog investigation (measurement proof, no production change; production = the AEA consumer)', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.spyOn(Math, 'random').mockReturnValue(0.5); DB_MS = 50; });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  it('pins the production facts the model relies on (the bounded per-user-lane consumer, stream calls, the permit-only gate, timeouts)', () => {
    const consumer = readFileSync(join(__dirname, 'post-response-intelligence-consumer.service.ts'), 'utf8');
    const redis = readFileSync(join(__dirname, 'redis-post-response-consumer.ts'), 'utf8');
    const gate = readFileSync(join(__dirname, '../live-analysis/post-response-background-gate.ts'), 'utf8');
    const conversation = readFileSync(join(__dirname, '../conversation/conversation.service.ts'), 'utf8');
    // CTKL-01 AEA: ONE reader per process filling a bounded hold (POST_RESPONSE_HOLD_LIMIT, default 64, at most
    // POST_RESPONSE_USER_HOLD_LIMIT, default 4, per user - measurement defect 1; it was 2 x POST_RESPONSE_CONCURRENCY); one dispatch per
    // user at a time, readiness before acquire (500 ms doubling to 8 s), the permit per dispatch.
    expect(consumer).toContain('while (!this.stopped) await this.fill();');
    expect(consumer).toContain('private readonly capacity = postResponseHoldLimit();');
    expect(consumer).toContain('private readonly userHoldLimit = postResponseUserHoldLimit();');
    expect(consumer).toContain('export const POST_RESPONSE_CONCURRENCY_DEFAULT = 4;');
    expect(consumer).toContain('export const POST_RESPONSE_READINESS_POLICY = Object.freeze({ firstBackoffMs: 500, maxBackoffMs: 8_000 });');
    expect(consumer).toMatch(/await this\.backgroundGate\.enter\(entry\.envelope\)/u);
    expect(redis).toContain(`BLOCK:${READ_BLOCK_MS}}`);
    expect(redis).toContain(`xAutoClaim(this.stream,this.group,this.consumer,${XAUTOCLAIM_MIN_IDLE_MS},'0-0',{COUNT:${RECLAIM_COUNT}})`);
    report('consumer under test', { reclaimCount: RECLAIM_COUNT, f7TouchFence: consumer.includes('this.redis.touch(') });
    expect(gate).toContain('POST_RESPONSE_GATE_POLICY = Object.freeze({ permitWaitMs: 5_000 })');
    // A text turn's semantic establishment runs AFTER the orchestrated turn (whose finalization committed the outbox event).
    // D-CTKL-05 passes the person's zone as a spread of options (empty without one); the call order is the pinned fact.
    expect(conversation).toContain('return this.establishSemanticChain(userId, await this.orchestrator.orchestrate(accessToken, userId, turn, ...options));');
    expect([DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS, DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS, DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS, DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS]).toEqual([25_000, 5_000, 5_000, 10_000]);
  });

  it('1. one post-response execution, stage by stage (measured provider latencies, modelled DB cost), and its dependency-bound critical path', async () => {
    const rows: Record<string, unknown> = {};
    for (const dbMs of [20, 50]) for (const [name, profile] of [['measured-low', MEASURED_LOW], ['measured-high', MEASURED_HIGH], ['prior-proof profile', PRIOR_PROOF_PROFILE]] as const) {
      DB_MS = dbMs;
      const acct = new Accounting(); frontier.at.clear();
      const ledger = new FakeLedger(acct);
      const turn = { turnId: randomUUID(), userId: randomUUID(), sessionId: randomUUID() };
      const dispatcher = buildDispatcher(acct, ledger, () => ({ profile, index: 1 }));
      const gate = new DatabasePostResponseBackgroundGate(countedPermits(acct));
      const began = Date.now();
      const run = (async () => { const entered = await gate.enter(envelopeOf(turn)); const done = await dispatcher.dispatch(envelopeOf(turn)); await entered!.release(); return done; })();
      await jest.advanceTimersByTimeAsync(60_000);
      expect(await run).toBe(true);
      const execution = ledger.byTurn.get(turn.turnId)!;
      expect(execution.state).toBe('COMPLETED');
      const wall = execution.finishedAt! - began + DB_MS; // + the permit release after finish (no session lease is taken: Addendum D)
      const stages = [...acct.stages.entries()].sort((a, b) => a[0].localeCompare(b[0]));
      const total = stages.reduce((sum, [, c]) => sum + c.dbMs + c.providerMs, 0);
      expect(total).toBe(wall); // the stages account for the whole execution: it is strictly sequential
      const ms = (key: string) => { const c = acct.stages.get(key)!; return c.dbMs + c.providerMs; };
      // Dependency-bound critical path (edges from the code, see the findings document §2): everything after authority
      // could at best overlap (a) eligibility+intent with association, (b) brain context, housekeeping and the HIM/grounding
      // reads with the provider chain. Persistence, confidence and the gap sync stay last.
      const head = ms('00 gate (permit)') + ms('01 acquire + effects') + ms('02 authority + canonical reread');
      const chain = ms('06 memory write') + ms('07 understanding capture') + Math.max(ms('08 association'), ms('09b eligibility') + ms('10 intent')) + ms('12 candidate generation') + ms('13 persistence') + ms('14 confidence + gap sync + finish');
      const sideBranches = Math.max(ms('03 withdrawn-evidence housekeeping'), ms('05 brain context'), ms('11 HIM read + grounding universe'));
      const criticalPath = head + Math.max(chain, sideBranches);
      rows[`${name} @ DB ${dbMs} ms`] = {
        totalMs: total, dbRoundTrips: stages.reduce((s, [, c]) => s + c.rt, 0), dbMs: stages.reduce((s, [, c]) => s + c.dbMs, 0), providerMs: stages.reduce((s, [, c]) => s + c.providerMs, 0),
        dependencyBoundCriticalPathMs: criticalPath, savedByMaximalIntraExecutionConcurrencyMs: total - criticalPath,
        stages: Object.fromEntries(stages.map(([k, c]) => [k, { rt: c.rt, dbMs: c.dbMs, providerMs: c.providerMs }])),
      };
    }
    report('stage-breakdown', rows);
  });

  it('2. reproduces the reported 71 s and separates its causes (same 6 turns 3 s apart, one instance, live call)', async () => {
    const sixFast = [0, 3_000, 6_000, 9_000, 12_000, 15_000];
    const out: Record<string, unknown> = {};
    // (a) exactly the earlier proof's conditions: prior profile, no live-layer interaction.
    for (const [name, profile, cu] of [
      ['prior profile, frontier always established (the 71 s case)', PRIOR_PROOF_PROFILE, [0]],
      ['measured cycle, frontier always established', MEASURED_CYCLE, [0]],
      ['measured cycle + call-analysis worker holding the session lease per item (CU low..high)', MEASURED_CYCLE, CU_CYCLE],
    ] as const) {
      const r = await simulate({ consumer: 'PRODUCTION', instances: 1, horizonMs: 600_000, sessions: [{ label: 'A', liveCall: true, turnEnds: sixFast, profile, cuMs: cu }] });
      out[name] = { ...r.bySession.A, deferredByGate: r.deferredByGate, lagsSec: r.turns.map(t => sec(t.lagMs)) };
    }
    report('six-fast-turns', out);
    expect((out['prior profile, frontier always established (the 71 s case)'] as { maxLagMs: number }).maxLagMs).toBeGreaterThan(65_000);
  });

  it('3. serialization scope: does an unrelated user B wait behind user A (one instance, production consumer) - and with the test-local lanes model', async () => {
    const aCall = [0, 3_000, 6_000, 9_000, 12_000, 15_000];
    const out: Record<string, unknown> = {};
    const bAlone = await simulate({ consumer: 'PRODUCTION', instances: 1, horizonMs: 300_000, sessions: [{ label: 'B', liveCall: false, turnEnds: [4_000], profile: MEASURED_CYCLE, cuMs: [CU_LOW] }] });
    out['B alone (text turn at 4 s)'] = bAlone.bySession.B;
    for (const [name, consumer, cu] of [
      ['production consumer, A without live-layer contention', 'PRODUCTION', [0]],
      ['production consumer, A with call-analysis worker contention', 'PRODUCTION', CU_CYCLE],
      ['test-local lanes model (4), A with call-analysis worker contention', { lanes: 4 }, CU_CYCLE],
    ] as const) {
      const r = await simulate({ consumer, instances: 1, horizonMs: 600_000, sessions: [
        { label: 'A', liveCall: true, turnEnds: aCall, profile: MEASURED_CYCLE, cuMs: cu },
        { label: 'B', liveCall: false, turnEnds: [4_000], profile: MEASURED_CYCLE, cuMs: [CU_LOW] },
      ] });
      out[name] = { A: r.bySession.A, B: r.bySession.B, deferredByGate: r.deferredByGate };
    }
    report('multi-user-interference', out);
  });

  it('4. text turns: the outbox event precedes the semantic establishment - the frontier race and its 30 s reclaim penalty', async () => {
    const out: Record<string, unknown> = {};
    const ends = [0, 15_000, 30_000, 45_000, 60_000, 75_000];
    for (const [name, cu, consumer] of [
      ['text, CU low (4.5 s)', [CU_LOW], 'PRODUCTION'], ['text, CU high (10.6 s)', [CU_HIGH], 'PRODUCTION'], ['text, CU cycle', CU_CYCLE, 'PRODUCTION'],
      ['text, CU cycle, lanes with in-lane backoff', CU_CYCLE, { lanes: 4 }],
    ] as const) {
      const r = await simulate({ consumer, instances: 1, horizonMs: 400_000, sessions: [{ label: 'T', liveCall: false, turnEnds: ends, profile: MEASURED_CYCLE, cuMs: cu }] });
      out[name] = { ...r.bySession.T, lagsSec: r.turns.map(t => sec(t.lagMs)) };
    }
    report('text-frontier-race', out);
  });

  it('5. a natural 45-minute conversation: steady state or unbounded backlog (one user; then N concurrent users)', async () => {
    const out: Record<string, unknown> = {};
    const duration = 45 * 60_000;
    const oneUser = naturalTurnEnds(duration, 7);
    const gaps = oneUser.slice(1).map((t, i) => t - oneUser[i]);
    out.arrivals = { turns: oneUser.length, meanGapSec: sec(gaps.reduce((a, b) => a + b, 0) / gaps.length), minGapSec: sec(Math.min(...gaps)) };
    for (const [name, liveCall, cu] of [['text session', false, CU_CYCLE], ['live call session', true, CU_CYCLE]] as const) {
      const r = await simulate({ consumer: 'PRODUCTION', instances: 1, horizonMs: duration + 400_000, sessions: [{ label: 'U', liveCall, turnEnds: oneUser, profile: MEASURED_CYCLE, cuMs: cu }] });
      const third = Math.floor(r.backlog.series.length / 3);
      out[`1 user, ${name}, production consumer`] = { ...r.bySession.U, maxOutstanding: r.backlog.maxOutstanding, outstandingFirstThirdMean: mean(r.backlog.series.slice(0, third)), outstandingLastThirdMean: mean(r.backlog.series.slice(2 * third, 3 * third)), drainAfterLastTurnSec: sec(r.backlog.drainAfterLastTurnMs), analysis: r.analysis };
      // CTKL-01 Addendum D acceptance: every turn completes, no false stale refusal, outstanding work does not grow across thirds.
      expect(r.bySession.U.notCompleted).toBe(0);
      expect(r.analysis.staleFromPostResponse).toBe(0);
      expectNoGrowthAcrossThirds(r.backlog.series);
      if (liveCall) expect(r.analysis.genuineStale).toBe(0);
    }
    out['HISTORY (0220 write leases, retired; recorded at 78322b63)'] = { '1 user, live call session, production consumer': HISTORY_WRITE_LEASES['229-turn live session'] };
    // The text session's sensitivity: the modelled DB cost at 20 ms, and a 90-minute conversation (trend over time).
    DB_MS = 20;
    const fast = await simulate({ consumer: 'PRODUCTION', instances: 1, horizonMs: duration + 400_000, sessions: [{ label: 'U', liveCall: false, turnEnds: oneUser, profile: MEASURED_CYCLE, cuMs: CU_CYCLE }] });
    out['1 user, text session, production consumer, DB 20 ms'] = { ...fast.bySession.U, maxOutstanding: fast.backlog.maxOutstanding, drainAfterLastTurnSec: sec(fast.backlog.drainAfterLastTurnMs) };
    DB_MS = 50;
    const ninety = naturalTurnEnds(90 * 60_000, 7);
    const long = await simulate({ consumer: 'PRODUCTION', instances: 1, horizonMs: 90 * 60_000 + 600_000, sessions: [{ label: 'U', liveCall: false, turnEnds: ninety, profile: MEASURED_CYCLE, cuMs: CU_CYCLE }] });
    const quarter = Math.floor(long.turns.length / 4);
    const byQuarter = [0, 1, 2, 3].map(q => sec(mean(long.turns.slice(q * quarter, (q + 1) * quarter).map(t => t.lagMs))));
    out['1 user, text session, production consumer, 90 min'] = { turns: long.turns.length, meanLagSecByQuarter: byQuarter, maxLagSec: sec(long.bySession.U.maxLagMs), maxOutstanding: long.backlog.maxOutstanding, notCompleted: long.bySession.U.notCompleted, drainAfterLastTurnSec: sec(long.backlog.drainAfterLastTurnMs) };
    report('long-conversation-1-user', out);
  });

  it('7. live call: post-response takes no session lease and the analysis commits revalidate exactly their inputs (Addendum D)', async () => {
    const out: Record<string, unknown> = {};
    const thirty = naturalTurnEnds(30 * 60_000, 7);
    const six = [0, 3_000, 6_000, 9_000, 12_000, 15_000];
    const COUNTERFACTUAL_30 = '30-min call, COUNTERFACTUAL: no post-response lease with the v1 Same-SP sequence check';
    const rows = [
      ['6 fast exchanges, production consumer (no post-response lease, exact-input revalidation)', six, 600_000, 'EXACT_INPUTS', 'PRODUCTION'],
      ['30-min call, production consumer (no post-response lease, exact-input revalidation)', thirty, 30 * 60_000 + 600_000, 'EXACT_INPUTS', 'PRODUCTION'],
      ['30-min call, test-local lanes model (4) (no post-response lease, exact-input revalidation)', thirty, 30 * 60_000 + 600_000, 'EXACT_INPUTS', { lanes: 4 }],
      ['6 fast exchanges, COUNTERFACTUAL: no post-response lease with the v1 Same-SP sequence check', six, 600_000, 'SAME_SP_SEQUENCE', 'PRODUCTION'],
      [COUNTERFACTUAL_30, thirty, 30 * 60_000 + 600_000, 'SAME_SP_SEQUENCE', 'PRODUCTION'],
    ] as const;
    const results: Record<string, SimResult> = {};
    for (const [name, turnEnds, horizon, commitRule, consumer] of rows) {
      const r = await simulate({ consumer, instances: 1, horizonMs: horizon, commitRule, sessions: [{ label: 'C', liveCall: true, turnEnds, profile: MEASURED_CYCLE, cuMs: CU_CYCLE }] });
      results[name] = r;
      const live = r.turns.map(t => t.liveLayerDelayMs).filter(Number.isFinite).sort((x, y) => x - y);
      out[name] = { ...r.bySession.C, deferredByGate: r.deferredByGate, maxOutstanding: r.backlog.maxOutstanding, outstandingByThirdMean: thirds(r.backlog.series),
        liveLayerDelayP50Sec: sec(live[Math.floor(live.length / 2)] ?? 0), liveLayerDelayMaxSec: sec(live[live.length - 1] ?? 0), analysis: r.analysis };
    }
    out['HISTORY (0220 write leases, retired; recorded at 78322b63)'] = { '6 fast exchanges': HISTORY_WRITE_LEASES['6 fast exchanges'], '30-min call': HISTORY_WRITE_LEASES['30-min call'] };
    report('live-call-lease', out);
    // Acceptance (production rows): every turn completes, post-response causes no stale refusal, no genuine one exists in a
    // call (one serial worker), no paid re-evaluation, no provider-free unit, outstanding work does not grow across thirds -
    // and post-response writes really do interleave with the worker's items (they no longer wait for them).
    for (const [name, , , commitRule] of rows) {
      if (commitRule !== 'EXACT_INPUTS') continue;
      const r = results[name];
      expect(r.bySession.C.notCompleted).toBe(0);
      expect([r.analysis.staleFromPostResponse, r.analysis.genuineStale, r.analysis.providerFreeUnits, r.analysis.paidReEvaluations]).toEqual([0, 0, 0, 0]);
      expect(r.analysis.commits).toBe(r.bySession.C.turns);
      expect(r.analysis.clockWritesDuringWorkerItem).toBeGreaterThan(0);
      expectNoGrowthAcrossThirds(r.backlog.series);
    }
    // The counterfactual shows what the sequence check alone would cost without a post-response lease: false refusals and
    // paid re-evaluations, every one caused by post-response (why 0220 needed its lease, and why 0222 does not).
    const counterfactual = results[COUNTERFACTUAL_30];
    expect(counterfactual.analysis.staleFromPostResponse).toBeGreaterThan(0);
    expect(counterfactual.analysis.genuineStale).toBe(0);
    expect(counterfactual.analysis.paidReEvaluations).toBeGreaterThan(0);
  });

  it('6. N concurrent natural conversations on one instance: production consumer vs the test-local lanes model (15 minutes)', async () => {
    const out: Record<string, unknown> = {};
    const duration = 15 * 60_000;
    for (const users of [1, 2, 3]) for (const consumer of ['PRODUCTION', { lanes: 4 }] as const) {
      const sessions = Array.from({ length: users }, (_, u) => ({ label: `U${u + 1}`, liveCall: false, turnEnds: naturalTurnEnds(duration, 11 + u, u * 2_000), profile: MEASURED_CYCLE, cuMs: CU_CYCLE }));
      const r = await simulate({ consumer, instances: 1, horizonMs: duration + 1_200_000, sessions });
      const all = Object.values(r.bySession);
      out[`${users} user(s), ${consumer === 'PRODUCTION' ? 'production consumer' : 'lanes model(4)'}`] = {
        turns: all.reduce((s, x) => s + x.turns, 0), worstMaxLagSec: sec(Math.max(...all.map(x => x.maxLagMs))), worstLastLagSec: sec(Math.max(...all.map(x => x.lastLagMs))),
        meanLagSec: sec(mean(all.map(x => x.meanLagMs))), maxOutstanding: r.backlog.maxOutstanding, drainAfterLastTurnSec: sec(r.backlog.drainAfterLastTurnMs),
        notCompleted: all.reduce((s, x) => s + x.notCompleted, 0), redelivered: all.reduce((s, x) => s + x.redelivered, 0), maxStaleTurnsAtReply: Math.max(...all.map(x => x.maxStaleTurnsAtReply)),
        states: all.reduce<Record<string, number>>((acc, x) => { for (const [k, v] of Object.entries(x.states)) acc[k] = (acc[k] ?? 0) + v; return acc; }, {}),
      };
    }
    // Two instances, production consumer, three users (the stream spreads entries over both consumers).
    const sessions = Array.from({ length: 3 }, (_, u) => ({ label: `U${u + 1}`, liveCall: true, turnEnds: naturalTurnEnds(duration, 11 + u, u * 2_000), profile: MEASURED_CYCLE, cuMs: CU_CYCLE }));
    const two = await simulate({ consumer: 'PRODUCTION', instances: 2, horizonMs: duration + 1_200_000, sessions });
    const all = Object.values(two.bySession);
    out['3 users (live calls), production consumer, 2 instances'] = { worstMaxLagSec: sec(Math.max(...all.map(x => x.maxLagMs))), meanLagSec: sec(mean(all.map(x => x.meanLagMs))), maxOutstanding: two.backlog.maxOutstanding, notCompleted: all.reduce((s, x) => s + x.notCompleted, 0), outstandingByThirdMean: thirds(two.backlog.series), analysis: two.analysis };
    out['HISTORY (0220 write leases, retired; recorded at 78322b63)'] = { '3 users (live calls), production consumer, 2 instances': HISTORY_WRITE_LEASES['3 users live calls 2 instances'] };
    expect(all.reduce((s, x) => s + x.notCompleted, 0)).toBe(0);
    expect([two.analysis.staleFromPostResponse, two.analysis.genuineStale, two.analysis.providerFreeUnits]).toEqual([0, 0, 0]);
    expectNoGrowthAcrossThirds(two.backlog.series);
    report('n-users', out);
  });
});

/** The mean outstanding work in each third of the sampled series (one sample every 10 s over the horizon). */
function thirds(series: readonly number[]): { first: number; middle: number; last: number } {
  const third = Math.floor(series.length / 3);
  return { first: mean(series.slice(0, third)), middle: mean(series.slice(third, 2 * third)), last: mean(series.slice(2 * third, 3 * third)) };
}
/** CTKL-01 Addendum D acceptance: outstanding work does not grow across thirds - the last third's mean is no higher than the
 * larger of the first two (plus one entry of sampling noise). A diverging run fails this (the 0220 30-min call: 55.5). */
function expectNoGrowthAcrossThirds(series: readonly number[]): void {
  const t = thirds(series);
  expect(t.last).toBeLessThanOrEqual(Math.max(t.first, t.middle) + 1);
}
/** The same scenarios measured at 78322b63 with the 0220 short write lease (retired before shipping by Addendum D). */
const HISTORY_WRITE_LEASES = Object.freeze({
  '6 fast exchanges': { turns: 6, notCompleted: 0, maxLagSec: 98.9, p50LagSec: 77.1, maxOutstanding: 6 },
  '30-min call': { turns: 151, notCompleted: 25, p50LagSec: 912.1, maxOutstanding: 75, outstandingLastThirdMean: 55.53 },
  '229-turn live session': { turns: 229, notCompleted: 82, p50LagSec: 1343.0, maxOutstanding: 115, outstandingFirstThirdMean: 26.56, outstandingLastThirdMean: 99.95 },
  '3 users live calls 2 instances': { worstMaxLagSec: 935.4, meanLagSec: 568.1, maxOutstanding: 152, notCompleted: 0 },
});
function mean(values: readonly number[]): number { return values.length === 0 ? 0 : Math.round(values.reduce((a, b) => a + b, 0) / values.length * 100) / 100; }
