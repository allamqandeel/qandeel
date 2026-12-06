// S8B-05 CP3 - the Durable Ordered Analysis Worker (contract v1.2 Part A, A3.3; A1 §1 - §3; migration 0191).
//
// Live Analysis runs DURING the call: each numbered call turn is established one half at a time - the USER half as soon
// as it is committed (while its reply is still generating), the reply's half when its exchange closes - in the session's
// analysis order, which migration 0191 owns:
//
//   - one active worker per session across every instance: 0191's claim takes the session's semantic lease (an analysis
//     lock separate from 0131's work lease) and the head item's lease; a crashed worker's leases lapse and the item is
//     claimed again; a half that was committed before the crash is REPLAYED from storage with zero provider calls;
//   - FIFO by the call's turn order (call_turn_index, never a timestamp); the session's unestablished pre-call exchanges
//     first (O3b / B1);
//   - B2 / L4: an item is never skipped or dropped - a provider outage, a 429 or a stale context is a retry with backoff
//     (L5: three attempts, then PARKED and retried later within the daily budget); only an integrity failure confirmed
//     twice abandons the item, with its reply (B3);
//   - one shared background permit per item, asked before its context is read (A1 §3); L2: in the default mode the
//     permit waits while this person's reply is generating with nothing heard yet (M1), and in AT_COMMIT mode it does
//     not (M1′). The mode is configuration, measured by the CP3 synthetic proof, never changed silently.
//
// S3 after the call ended (A3.1, R5′): an exchange of an ENDED call whose Safety was never stored stays OPEN (0191 closes
// with the END only an exchange whose Safety is stored). The sweep recomputes that Safety with the SAME gate over the SAME
// context reader, stores it once, then closes the exchange (CALL_ENDING), which queues the reply's half and writes the
// turn's one completion event. A context that cannot be read leaves it for the next scan: never a default ALLOW / BLOCK.
//
// INTEL-LIVE-01 CP1 (A1 §3 rule 5): when the call's provisional attention lane is ON, a USER or ASSISTANT half that this
// worker settled is followed by the attention settlement of that half (0204: what the durable half established confirms
// or expires the provisional subjects of its window). Best effort: a lost settlement is found by the scan's sweep
// (`settleDue`); no model is called and nothing waits on the voice path.
//
// CALL-ATTR-01 (2026-11-27): each claimed item's provider work runs inside ONE AI-COST-01 attribution scope made of the
// durable claim's own identities (0191: the payer, the session drained, the item's committed source turn), so a
// recovered or re-claimed item is attributed exactly as its first attempt; without it the accounting boundary refuses
// every analysis provider call before it starts.
//
// INTEL-RECOVERY-01 (QRE-01 P1, 2026-12-02): a failure is settled with its provider-neutral CLASS (semantic-failure-class),
// never "the provider is unavailable" for everything. After the paid attempts (L5's three), an item whose last failure
// was paid or QANDEEL's own (timeout, an error answer, an input refusal, a context that kept moving) is completed
// PROVIDER_FREE: the turn is kept whole and recorded as uncertain, the session's order moves on, and nothing is paid for
// again. An unreachable provider costs nothing to wait for, so that item keeps waiting (PARKED, then asked again) rather
// than being given up. The written exchanges deferred behind a call (0210, P16) are EXCHANGE items like the pre-call ones.
//
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, QAN-BL-INTEL-13): a written exchange whose in-request establishment failed is a
// CALL-LESS EXCHANGE item of the same order (its callId is null), established exactly like the pre-call and deferred ones;
// an item the database marks provider_free (a STRANDED exchange, 0210 D2) is completed PROVIDER_FREE with no provider call.
//
// Nothing here logs. Observations carry identifiers, instants and counts, never words.

import { randomUUID } from 'node:crypto';
import type { ConversationTurn } from '../conversation/conversation.types';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { CALL_CONTEXT_POLICY } from '../conversation/live-call-reply.service';
import { establishmentIntegrityReason, type ConversationSemanticEstablishmentService } from '../live-focus/conversation-semantic-establishment.service';
import { CallHalfOrderError, ConversationSemanticUnavailableError } from '../live-focus/conversation-semantic-runtime.types';
import { PAID_SEMANTIC_ATTEMPTS, PROVIDER_FREE_AFTER, semanticFailureClass, type SemanticAnalysisMode, type SemanticFailureClass } from '../live-focus/semantic-failure-class';
import { MAX_SEMANTIC_STALE_CONTEXT_RETRIES } from '../live-focus/conversation-semantic-runtime.types';
import type { LiveCallAnalysisKick, LiveCallAnalysisListener } from '../voice/call-turn/live-call-analysis.signal';
import type { BackgroundPermitGate } from './background-permits';
import type { CallAnalysisClaim, CallAnalysisHalf, CallAnalysisSettleOutcome, CallAnalysisStore } from './call-analysis.repository';

/** L2 as configuration (A1 §3): M1 starts an item's provider work after the reply's first audio, M1′ at the commit. */
export type CallAnalysisStart = 'AFTER_FIRST_AUDIO' | 'AT_COMMIT';
export const CALL_ANALYSIS_START_ENV = 'LIVE_CALL_ANALYSIS_START';
export function callAnalysisStart(environment: NodeJS.ProcessEnv = process.env): CallAnalysisStart {
  // The contract's default is L2's yield (M1). AT_COMMIT (M1′) only when set explicitly.
  return environment[CALL_ANALYSIS_START_ENV] === 'AT_COMMIT' ? 'AT_COMMIT' : 'AFTER_FIRST_AUDIO';
}

/** A layer's configured timeout: its environment value when it is a positive integer (the layer's own loader validates it at start), else its default. */
export function configuredLayerTimeoutMs(environment: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const value = Number(environment[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

/**
 * CTKL-01 T6-B R3 (review item 7): the longest one claimed item's work can legitimately take, DERIVED - no number of its
 * own. One attempt is: the permit wait; the segmentation of both halves (concurrent: one segmentation timeout); then, for
 * every committed unit of both halves (at most MAX_UNITS_PER_COMMIT_BATCH each), the focus, Thread and continuity calls in
 * sequence, each bounded by its configured timeout with zero provider-side retries (the layers' configs), the whole walk
 * repeated once more at most for a stale context (MAX_SEMANTIC_STALE_CONTEXT_RETRIES). The heartbeat keeps a claim alive
 * that long and no longer; a worker still holding it then is stuck, not slow. The layers' configured timeouts and the unit
 * batch come from ConversationModule (callAnalysisChainTimeouts), the one wiring that may read those layers' directories.
 */
export interface CallAnalysisChainTimeouts {
  readonly segmentationMs: number;
  readonly focusMs: number;
  readonly threadMs: number;
  readonly continuityMs: number;
  /** The most committed units one half can carry (MAX_UNITS_PER_COMMIT_BATCH). */
  readonly unitsPerHalf: number;
}
export function callAnalysisClaimBoundMs(permitWaitMs: number, chain: CallAnalysisChainTimeouts): number {
  return permitWaitMs + chain.segmentationMs
    + 2 * chain.unitsPerHalf * (chain.focusMs + chain.threadMs + chain.continuityMs) * (1 + MAX_SEMANTIC_STALE_CONTEXT_RETRIES);
}

const PERMIT_WAIT_MS = 15_000;

export const CALL_ANALYSIS_POLICY = Object.freeze({
  /** INTEL-RECOVERY-01: the attempts asked of a provider before a paid or internal failure is completed provider-free (L5). */
  paidAttempts: PAID_SEMANTIC_ATTEMPTS,
  /** The scan that finds work no kick announced (a crashed worker's lapsed lease, a due retry, a call ended elsewhere). */
  scanIntervalMs: 2_000,
  scanLimit: 50,
  /** Items one drain takes before it yields to the scan (the queue is never skipped; this only bounds one loop). */
  maxItemsPerDrain: 64,
  /** The longest an item waits for its permit (longer than L2's critical window) before it is released, uncounted. */
  permitWaitMs: PERMIT_WAIT_MS,
  /** A BUSY session (another worker or a post-response execution holds its lease) is asked again after this. */
  busyRetryMs: 250,
  /** The latest a WAITING item's own timer is set (the scan covers anything later). */
  maxTimerMs: 30_000,
  sweepLimit: 20,
  /**
   * CTKL-01 T6-B (0226): the claim's heartbeat. Every heartbeatMs the worker extends its live claim to 0191's item lease
   * (120 s) from now - one short statement, no lock or transaction held across the provider call. It stops on the first
   * LOST (the claim lapsed or moved: never revived), before the item is settled (R3: never racing the settlement), and
   * after the worker's maxClaimHoldMs - DERIVED from the configured layer timeouts (callAnalysisClaimBoundMs; R3, no number
   * of its own; ConversationModule provides it): the claim then lapses within one lease and is transferable. A renewal lost in transport is retried at the next
   * beat, inside the lease's margin.
   */
  heartbeatMs: 30_000,
  // CTKL-01 T6-B R3 (0225 R3-1): the recovery signal reuses scanLimit (items woken per signal) and scanIntervalMs (at most
  // one signal per instance per interval); it has no number of its own. TASK 6 OC-B: it is sent when the analysis provider
  // ANSWERED in this instance (providerAnswered), not only after this worker's own commit.
});

/** What the worker observed, for measurement only (no words, no content). */
export type CallAnalysisObservation =
  | { readonly kind: 'KICK'; readonly sessionId: string; readonly reason: LiveCallAnalysisKick | 'SCAN'; readonly at: number }
  | { readonly kind: 'CLAIMED'; readonly sessionId: string; readonly callTurnIndex: number; readonly half: CallAnalysisHalf; readonly attempt: number; readonly at: number }
  | { readonly kind: 'PERMIT'; readonly sessionId: string; readonly callTurnIndex: number; readonly half: CallAnalysisHalf; readonly waitedMs: number; readonly granted: boolean; readonly at: number }
  | {
    readonly kind: 'ESTABLISHED'; readonly sessionId: string; readonly callTurnIndex: number; readonly half: CallAnalysisHalf;
    readonly outcome: 'COMMITTED' | 'REPLAYED'; readonly units: number; readonly liveFocusTransitions: number; readonly at: number;
  }
  | {
    readonly kind: 'SETTLED'; readonly sessionId: string; readonly callTurnIndex: number; readonly half: CallAnalysisHalf;
    readonly outcome: CallAnalysisSettleOutcome; readonly failure: string | null; readonly queueState: string | null; readonly at: number;
  }
  | { readonly kind: 'S3'; readonly sessionId: string; readonly callTurnIndex: number; readonly result: 'CLOSED' | 'LEFT_OPEN'; readonly at: number }
  /** CTKL-01 T6-B (0226): the claim's heartbeat stopped because the claim was LOST, or at its bound. */
  | { readonly kind: 'HEARTBEAT'; readonly sessionId: string; readonly callTurnIndex: number; readonly half: CallAnalysisHalf; readonly outcome: 'LOST' | 'BOUND_REACHED'; readonly at: number }
  /** CTKL-01 T6-B R3 (0225 R3-1): the recovery signal woke parked items of these many sessions (a count, nothing else). */
  | { readonly kind: 'RECOVERY_WAKE'; readonly sessions: number; readonly at: number }
  /**
   * TASK 6 OC-B: a retry of the head of this session was refused by the person's daily attempt budget (0191; since 0231 an
   * item's first attempt is never counted): it is PARKED, durably and whole, until the budget allows again (the next UTC
   * day), never skipped or dropped. Counted, content-free.
   */
  | { readonly kind: 'BUDGET_DEFERRED'; readonly sessionId: string; readonly callTurnIndex: number | null; readonly until: string | null; readonly at: number };

/** S3's one gate after the call ended: the conversation's ONE fold and gate over the given reader (LiveCallReplyService). */
export interface EndedCallSafety {
  settleEndedCallSafety(request: {
    readonly content: string;
    readonly readContext: () => Promise<unknown>;
    readonly storeSafety: (disposition: 'ALLOW' | 'GUIDED' | 'BLOCK') => Promise<void>;
  }): Promise<void>;
}

export interface CallAnalysisWorkerDeps {
  readonly store: CallAnalysisStore;
  readonly semantic: Pick<ConversationSemanticEstablishmentService, 'establishCallHalf' | 'establishExchange'>;
  readonly permits: BackgroundPermitGate;
  readonly safety: EndedCallSafety;
  readonly start: CallAnalysisStart;
  /** CTKL-01 T6-B R3: the longest the heartbeat keeps one claim alive (callAnalysisClaimBoundMs; ConversationModule's CALL_ANALYSIS_CLAIM_BOUND_MS). */
  readonly maxClaimHoldMs: number;
  readonly observe?: (observation: CallAnalysisObservation) => void;
  readonly now?: () => number;
  /** INTEL-LIVE-01 CP1: the attention settlement (0204), present only while the lane is ON. */
  readonly attentionSettlement?: CallAttentionSettlement;
  /**
   * CTKL-01 T6-B (frontier wake): told, never awaited, that an item of this person settled for good (COMPLETE or
   * ABANDONED_INTEGRITY) - the frontier a post-response delivery of theirs may be waiting for. Best effort: a lost wake
   * falls back to the consumer's own readiness backoff.
   */
  readonly frontierSettled?: (userId: string) => void;
}

/** INTEL-LIVE-01 CP1: the two 0204 settlement commands the worker uses. */
export interface CallAttentionSettlement {
  settle(userId: string, callId: string, callTurnIndex: number, half: 'USER' | 'ASSISTANT'): Promise<unknown>;
  settleDue(limit: number): Promise<number>;
}

/** A failure code the queue accepts (`^[A-Z][A-Z0-9_]{0,63}$`). */
const code = (value: string): string => value.toUpperCase().replace(/[^A-Z0-9_]/gu, '_').replace(/^[^A-Z]+/u, '').slice(0, 64) || 'UNKNOWN_FAILURE';

export class CallAnalysisWorker implements LiveCallAnalysisListener {
  private readonly draining = new Set<string>();
  private readonly again = new Set<string>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly inFlight = new Set<Promise<void>>();
  /** Per session, the next kick that may end a permit wait early (the reply's first audio ends L2's window). */
  private readonly wakers = new Map<string, { readonly promise: Promise<void>; readonly resolve: () => void }>();
  private scanTimer: NodeJS.Timeout | null = null;
  private scanning = false;
  /** CTKL-01 T6-B R3: when this instance last sent the recovery signal (it sends at most one per scanIntervalMs). */
  private lastRecoveryWakeAt = Number.NEGATIVE_INFINITY;
  private stopped = true;
  private readonly now: () => number;

  constructor(private readonly deps: CallAnalysisWorkerDeps) {
    this.now = deps.now ?? Date.now;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.scanTimer = setInterval(() => this.track(this.scan()), CALL_ANALYSIS_POLICY.scanIntervalMs);
    this.scanTimer.unref?.();
    this.track(this.scan());
  }

  /** Stops scanning and kicking, and waits for the drains in flight (their items are settled or lapse; nothing is lost). */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.scanTimer) clearInterval(this.scanTimer);
    this.scanTimer = null;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const sessionId of [...this.wakers.keys()]) this.wake(sessionId);
    await Promise.allSettled([...this.inFlight]);
  }

  /** The voice path's kick: in memory, never awaited by it. */
  kick(sessionId: string, reason: LiveCallAnalysisKick | 'SCAN' = 'SCAN'): void {
    if (this.stopped) return;
    this.deps.observe?.({ kind: 'KICK', sessionId, reason, at: this.now() });
    // A drain waiting for its permit in L2's window asks again now rather than after its backoff step.
    if (reason === 'FIRST_AUDIO' || reason === 'EXCHANGE_CLOSED') this.wake(sessionId);
    // A closed exchange is no longer a live generation: every capacity wait in this instance asks again now.
    if (reason === 'EXCHANGE_CLOSED') this.deps.permits.capacityMayHaveChanged?.();
    setImmediate(() => this.track(this.drain(sessionId)));
  }

  private wake(sessionId: string): void {
    const waker = this.wakers.get(sessionId);
    this.wakers.delete(sessionId);
    waker?.resolve();
  }

  private nextWake(sessionId: string): Promise<void> {
    let waker = this.wakers.get(sessionId);
    if (!waker) {
      let resolve: () => void = () => undefined;
      const promise = new Promise<void>((r) => { resolve = r; });
      waker = { promise, resolve };
      this.wakers.set(sessionId, waker);
    }
    return waker.promise;
  }

  /** One scan: S3 for ended calls, then every session with work that may run now. Exported for the proofs. */
  async scan(): Promise<void> {
    if (this.scanning || this.stopped) return;
    this.scanning = true;
    try {
      await this.sweep();
      await this.deps.attentionSettlement?.settleDue(CALL_ANALYSIS_POLICY.sweepLimit).catch(() => 0);
      const sessions = await this.deps.store.listSessions(CALL_ANALYSIS_POLICY.scanLimit);
      for (const { sessionId } of sessions) this.kick(sessionId, 'SCAN');
    } catch {
      // The next scan tries again; nothing was claimed by a failed listing.
    } finally {
      this.scanning = false;
    }
  }

  /** Drains one session's analysis order, head first, until it is idle, waiting or held elsewhere. */
  async drain(sessionId: string): Promise<void> {
    if (this.stopped) return;
    if (this.draining.has(sessionId)) {
      this.again.add(sessionId);
      return;
    }
    this.draining.add(sessionId);
    try {
      for (let taken = 0; taken < CALL_ANALYSIS_POLICY.maxItemsPerDrain && !this.stopped; taken += 1) {
        const token = randomUUID();
        const claim = await this.deps.store.claim(sessionId, token);
        if (claim.outcome === 'CLAIMED') {
          await this.process(sessionId, claim, token);
          continue;
        }
        if (claim.outcome === 'BUSY') this.later(sessionId, CALL_ANALYSIS_POLICY.busyRetryMs);
        if (claim.outcome === 'BUDGET_EXHAUSTED') this.deps.observe?.({ kind: 'BUDGET_DEFERRED', sessionId, callTurnIndex: claim.callTurnIndex, until: claim.nextAttemptAt, at: this.now() });
        if (claim.outcome === 'WAITING' || claim.outcome === 'BUDGET_EXHAUSTED') this.laterAt(sessionId, claim.nextAttemptAt);
        break;
      }
    } catch {
      // A claim or settlement that failed in transport: the item's lease lapses and the scan claims it again.
    } finally {
      this.draining.delete(sessionId);
      this.wake(sessionId);
      if (this.again.delete(sessionId)) this.kick(sessionId, 'SCAN');
    }
  }

  private async process(sessionId: string, claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>, token: string): Promise<void> {
    const item = { sessionId, callId: claim.callId, callTurnIndex: claim.callTurnIndex, half: claim.half, claimToken: token };
    this.deps.observe?.({ kind: 'CLAIMED', sessionId, callTurnIndex: claim.callTurnIndex, half: claim.half, attempt: claim.attemptCount, at: this.now() });
    // CTKL-01 T6-B (0226): the claim's heartbeat runs from the claim until the item is settled. R3 (review S1): it is stopped,
    // and a beat in flight awaited, BEFORE the settlement - a renewal never races the holder's own settlement.
    const heartbeat = this.heartbeat(item);
    const settle = async (outcome: CallAnalysisSettleOutcome, failure: string | null): Promise<void> => {
      await heartbeat.stop();
      const settled = await this.deps.store.settle({ ...item, outcome, failureCode: failure });
      this.deps.observe?.({
        kind: 'SETTLED', sessionId, callTurnIndex: claim.callTurnIndex, half: claim.half, outcome, failure, queueState: settled.queueState, at: this.now(),
      });
      // CTKL-01 T6-B (frontier wake): the item settled for good, so a post-response delivery waiting on it may run now.
      if (settled.queueState === 'COMPLETE' || settled.queueState === 'ABANDONED_INTEGRITY') this.wakeFrontier(claim.userId);
    };
    try {
      await this.processClaimed(sessionId, claim, token, settle);
    } finally {
      await heartbeat.stop();
    }
  }

  private async processClaimed(
    sessionId: string,
    claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>,
    token: string,
    settle: (outcome: CallAnalysisSettleOutcome, failure: string | null) => Promise<void>,
  ): Promise<void> {
    // A1 §3: ONE permit for this item, before its context is read. L2 (M1): it waits while the reply is generating with
    // nothing heard yet. Not granted in time: released uncounted (RELEASE refunds the attempt) and asked again later.
    const permit = await this.deps.permits.acquire(claim.userId, 'CALL_ANALYSIS', {
      respectCriticalWindow: this.deps.start === 'AFTER_FIRST_AUDIO',
      maxWaitMs: CALL_ANALYSIS_POLICY.permitWaitMs,
      wake: () => this.nextWake(sessionId),
    });
    this.deps.observe?.({
      kind: 'PERMIT', sessionId, callTurnIndex: claim.callTurnIndex, half: claim.half, waitedMs: permit?.waitedMs ?? CALL_ANALYSIS_POLICY.permitWaitMs, granted: permit !== null, at: this.now(),
    });
    if (!permit) {
      await settle('RELEASE', null);
      this.later(sessionId, CALL_ANALYSIS_POLICY.busyRetryMs);
      return;
    }
    let released: Promise<void> | null = null;
    try {
      const failure = await this.establish(sessionId, claim, token);
      // The provider work is over: the slot goes back now, while the item is settled (the next item, here or anywhere,
      // need not wait for the settlement's round trip to find it free).
      released = permit.release();
      if (failure === null) {
        // An EXCHANGE item is settled COMPLETE by the worker (the full coordinator does not know the queue); a half was
        // settled COMPLETE by its own commit, so this only returns the session lease (ALREADY_SETTLED).
        await settle(claim.half === 'EXCHANGE' ? 'COMPLETE' : 'RELEASE', null);
      } else {
        await settle(failure.outcome, failure.code);
      }
    } finally {
      await (released ?? permit.release());
    }
    this.settleAttention(claim);
  }

  /** INTEL-LIVE-01 CP1: the half's attention settlement, never awaited by the queue (NOT_READY writes nothing; the sweep retries). */
  private settleAttention(claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>): void {
    const attention = this.deps.attentionSettlement;
    if (!attention || claim.half === 'EXCHANGE' || claim.callId === null) return;
    this.track(attention.settle(claim.userId, claim.callId, claim.callTurnIndex, claim.half).then(() => undefined, () => undefined));
  }

  /** Establishes the claimed item; null when it is established (now or already), else how to settle it. */
  private establish(
    sessionId: string,
    claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>,
    token: string,
  ): Promise<{ readonly outcome: Exclude<CallAnalysisSettleOutcome, 'COMPLETE'>; readonly code: string | null } | null> {
    // CALL-ATTR-01: the claim's payer, session and committed source turn (the half's own turn; the USER turn of an EXCHANGE).
    return runWithAiUsageAttribution({ userId: claim.userId, sessionId, sourceTurnId: claim.turnId }, () => this.establishAttributed(sessionId, claim, token));
  }

  private async establishAttributed(
    sessionId: string,
    claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>,
    token: string,
  ): Promise<{ readonly outcome: Exclude<CallAnalysisSettleOutcome, 'COMPLETE'>; readonly code: string | null } | null> {
    let mode: SemanticAnalysisMode = 'PROVIDER';
    try {
      mode = await this.modeFor(claim);
      return await this.establishItem(sessionId, claim, mode, token);
    } catch (error) {
      // CTKL-01 T6-B R3 (review item 7): the claim was lost while this attempt asked the provider (it outlasted the derived
      // bound, or its renewals were lost): the attempt was paid, so it is COUNTED (a paid timeout: the paid bound and the
      // provider-free completion apply), never refunded as an order refusal. A stale holder's settlement changes nothing
      // (NOT_HOLDER) once the item moved; an untransferred lapsed claim is settled as the counted failure it was.
      if (error instanceof CallHalfOrderError && error.reason === 'NOT_HOLDER' && mode === 'PROVIDER') {
        return { outcome: 'PROVIDER_FAILURE', code: 'PROVIDER_TIMEOUT' };
      }
      // INTEL-RECOVERY-01 (C3): the LAST paid attempt failed for a reason more attempts would pay for without helping
      // (`PROVIDER_FREE_AFTER`): the item is completed provider-free now, in this same claim, instead of first parking for
      // the retry delay while every later item of the session waits behind it. The bound stays the paid attempts.
      if (mode === 'PROVIDER' && claim.attemptCount >= CALL_ANALYSIS_POLICY.paidAttempts
        && error instanceof ConversationSemanticUnavailableError && PROVIDER_FREE_AFTER.has(semanticFailureClass(error))) {
        try {
          return await this.establishItem(sessionId, claim, 'PROVIDER_FREE', token);
        } catch (again) {
          return failureOf(again);
        }
      }
      return failureOf(error);
    }
  }

  /** Establishes the claimed item in the given mode; null when it is established (now or already). Throws on failure. */
  private async establishItem(
    sessionId: string,
    claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>,
    mode: SemanticAnalysisMode,
    token: string,
  ): Promise<{ readonly outcome: Exclude<CallAnalysisSettleOutcome, 'COMPLETE'>; readonly code: string | null } | null> {
    const ids = claim.half === 'EXCHANGE' && claim.assistantTurnId ? [claim.turnId, claim.assistantTurnId] : [claim.turnId];
    const turns = await this.deps.store.readTurns(claim.userId, sessionId, ids);
    const byId = (id: string | null): ConversationTurn | undefined => turns.find((turn) => turn.id === id);
    const turn = byId(claim.turnId);
    if (!turn) return { outcome: 'INTEGRITY_FAILURE', code: 'CALL_ANALYSIS_TURN_MISSING' };
    if (claim.half === 'EXCHANGE') {
      const reply = byId(claim.assistantTurnId);
      if (!reply) return { outcome: 'INTEGRITY_FAILURE', code: 'CALL_ANALYSIS_TURN_MISSING' };
      // The full path returns its delivery without a replay flag, so an EXCHANGE item is observed as COMMITTED even when
      // it was replayed from storage (the CP3 proof measures that replay by its provider calls: zero).
      const delivery = await this.deps.semantic.establishExchange(claim.userId, turn, reply,
        { backgroundPermitHeld: true, mode, analysisPath: 'CALL_EXCHANGE', attempt: claim.attemptCount, claimToken: token });
      this.established(sessionId, claim, 'COMMITTED', delivery.committedEvents.reduce((n, e) => n + e.unitCount, 0), delivery.liveFocusTransitions.length);
      return null;
    }
    // A call's half always names its call (0221's CHECK); a claim that does not is refused before any provider work.
    if (claim.callId === null) return { outcome: 'INTEGRITY_FAILURE', code: 'CALL_ANALYSIS_ORDER_INVALID' };
    const result = await this.deps.semantic.establishCallHalf(claim.userId, { callId: claim.callId, callTurnIndex: claim.callTurnIndex, half: claim.half }, turn,
      { mode, attempt: claim.attemptCount, claimToken: token });
    this.established(sessionId, claim, result.outcome, result.delivery.committedEvents.reduce((n, e) => n + e.unitCount, 0), result.delivery.liveFocusTransitions.length);
    return null;
  }

  /**
   * INTEL-RECOVERY-01: PROVIDER until the paid attempts are spent; after them, PROVIDER_FREE when the item's latest
   * failure is one more attempts would pay for without helping (`PROVIDER_FREE_AFTER`). The class is read from the
   * durable diagnostics, so a restarted worker decides exactly as the one before it. An unreadable class asks again.
   */
  private async modeFor(claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>): Promise<SemanticAnalysisMode> {
    // CTKL-01 (0221): a STRANDED exchange is never asked of a provider (0210 D2).
    if (claim.providerFree) return 'PROVIDER_FREE';
    if (claim.attemptCount <= CALL_ANALYSIS_POLICY.paidAttempts || !this.deps.store.readFailureClass) return 'PROVIDER';
    const latest = await this.deps.store.readFailureClass(claim.userId, claim.turnId).catch(() => null);
    return latest !== null && PROVIDER_FREE_AFTER.has(latest as SemanticFailureClass) ? 'PROVIDER_FREE' : 'PROVIDER';
  }

  private established(sessionId: string, claim: Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>, outcome: 'COMMITTED' | 'REPLAYED', units: number, transitions: number): void {
    this.deps.observe?.({
      kind: 'ESTABLISHED', sessionId, callTurnIndex: claim.callTurnIndex, half: claim.half, outcome, units, liveFocusTransitions: transitions, at: this.now(),
    });
  }

  /**
   * CTKL-01 TASK 6 OC-B (QAN-BL-INTEL-14): the analysis provider ANSWERED in this instance (the accounting boundary's
   * SUCCEEDED settlement of that provider, whoever's call it was - this worker's own establishment, the person's own live
   * reply or post-response stage, another session's work). That is the event a parked provider-path item waits for, so it
   * is the recovery signal's trigger; before, only this worker's own provider commit sent it, and one person alone - whose
   * parked head blocks their only session - never had one (T7 at LIVE-60). Synchronous and never failing for the caller;
   * rate-bounded below.
   */
  providerAnswered(): void {
    this.signalRecovery();
  }

  /**
   * CTKL-01 T6-B R3 (0225 R3-1): the provider path is reachable, so parked provider-path items need not wait out their
   * backoff. At most one signal per scanIntervalMs from this instance; the database wakes each parked item at most once in
   * its life (a woken item that fails again keeps its own backoff: never a probe loop); the woken sessions are kicked. Best
   * effort, never awaited by anyone: a lost signal leaves the items to their own backoff.
   */
  private signalRecovery(): void {
    const wake = this.deps.store.wakeRecovered?.bind(this.deps.store);
    if (!wake || this.stopped) return;
    const at = this.now();
    if (at - this.lastRecoveryWakeAt < CALL_ANALYSIS_POLICY.scanIntervalMs) return;
    this.lastRecoveryWakeAt = at;
    this.track(wake(CALL_ANALYSIS_POLICY.scanLimit).then((sessions) => {
      if (sessions.length === 0) return;
      this.deps.observe?.({ kind: 'RECOVERY_WAKE', sessions: sessions.length, at: this.now() });
      for (const woken of sessions) this.kick(woken, 'SCAN');
    }, () => undefined));
  }

  /** S3 after the end (A3.1): the same gate over the same reader, stored once, then the ONE close. */
  async sweep(): Promise<void> {
    const open = await this.deps.store.listUnsettledExchanges(CALL_ANALYSIS_POLICY.sweepLimit);
    for (const exchange of open) {
      try {
        if (exchange.safetyDisposition === null) {
          await this.deps.safety.settleEndedCallSafety({
            content: exchange.content,
            readContext: () => this.deps.store.readCallContext(exchange.userId, exchange.sessionId, exchange.callId, CALL_CONTEXT_POLICY.readLimit),
            storeSafety: async (disposition) => {
              const stored = await this.deps.store.storeSafety(exchange.userId, exchange.callId, exchange.callTurnIndex, disposition);
              if (stored !== 'STORED' && stored !== 'SAME') throw new Error('CALL_SAFETY_NOT_STORED');
            },
          });
        }
        const closed = await this.deps.store.closeEndedExchange(exchange.userId, exchange.callId, exchange.callTurnIndex, randomUUID(), randomUUID());
        const done = closed === 'CLOSED' || closed === 'ALREADY_CLOSED';
        this.deps.observe?.({ kind: 'S3', sessionId: exchange.sessionId, callTurnIndex: exchange.callTurnIndex, result: done ? 'CLOSED' : 'LEFT_OPEN', at: this.now() });
        if (done) this.kick(exchange.sessionId, 'EXCHANGE_CLOSED');
      } catch {
        // The context could not be read or the store refused: left OPEN for the next scan, never a default disposition.
        this.deps.observe?.({ kind: 'S3', sessionId: exchange.sessionId, callTurnIndex: exchange.callTurnIndex, result: 'LEFT_OPEN', at: this.now() });
      }
    }
  }

  /**
   * CTKL-01 T6-B (0226): the claim's heartbeat. One renewal every heartbeatMs while the item is processed; stops on the
   * first LOST / NOT_FOUND (the commit's fence then refuses this worker anyway) and at maxClaimHoldMs. Never awaited by
   * the item: the provider work does not wait on it, and a renewal that fails in transport is retried at the next beat.
   */
  private heartbeat(item: { sessionId: string; callId: string | null; callTurnIndex: number; half: CallAnalysisHalf; claimToken: string }): { stop(): Promise<void> } {
    const renew = this.deps.store.renew?.bind(this.deps.store);
    if (!renew) return { stop: async () => undefined };
    const startedAt = this.now();
    let stopped = false;
    let timer: NodeJS.Timeout | null = null;
    let inFlight: Promise<void> | null = null;
    const end = (outcome: 'LOST' | 'BOUND_REACHED'): void => {
      // R3: a beat that answers after stop() (the item is being settled) is not a lost claim.
      if (stopped) return;
      stopped = true;
      this.deps.observe?.({ kind: 'HEARTBEAT', sessionId: item.sessionId, callTurnIndex: item.callTurnIndex, half: item.half, outcome, at: this.now() });
    };
    const beat = async (): Promise<void> => {
      timer = null;
      if (stopped) return;
      if (this.now() - startedAt >= this.deps.maxClaimHoldMs) { end('BOUND_REACHED'); return; }
      try {
        const renewed = await renew(item);
        if (renewed.outcome !== 'RENEWED') { end('LOST'); return; }
      } catch {
        // Lost in transport: the lease still has (item lease - heartbeat) of margin; the next beat asks again.
      }
      schedule();
    };
    const schedule = (): void => {
      if (stopped) return;
      timer = setTimeout(() => {
        const running = beat().finally(() => { if (inFlight === running) inFlight = null; });
        inFlight = running;
        this.track(running);
      }, CALL_ANALYSIS_POLICY.heartbeatMs);
      timer.unref?.();
    };
    schedule();
    return {
      // R3 (review S1): no new beat after stop(), and a beat already sent is awaited before the caller settles.
      stop: async () => { stopped = true; if (timer) clearTimeout(timer); timer = null; await (inFlight ?? Promise.resolve()).catch(() => undefined); },
    };
  }

  /** CTKL-01 T6-B (frontier wake): best effort, never awaited, never failing the item. */
  private wakeFrontier(userId: string): void {
    try {
      this.deps.frontierSettled?.(userId);
    } catch {
      // The post-response consumer's readiness backoff finds the settled frontier on its own.
    }
  }

  private later(sessionId: string, ms: number): void {
    if (this.stopped || this.timers.has(sessionId)) return;
    const timer = setTimeout(() => {
      this.timers.delete(sessionId);
      this.kick(sessionId, 'SCAN');
    }, Math.max(1, Math.min(ms, CALL_ANALYSIS_POLICY.maxTimerMs)));
    timer.unref?.();
    this.timers.set(sessionId, timer);
  }

  private laterAt(sessionId: string, at: string | null): void {
    const due = at === null ? Number.NaN : Date.parse(at);
    this.later(sessionId, Number.isFinite(due) ? due - Date.now() : CALL_ANALYSIS_POLICY.scanIntervalMs);
  }

  private track(work: Promise<void>): void {
    this.inFlight.add(work);
    void work.finally(() => this.inFlight.delete(work));
  }
}

/** How a failed establishment is settled: the analysis order's refusal uncounted, integrity terminal, the rest a counted retry. */
function failureOf(error: unknown): { readonly outcome: Exclude<CallAnalysisSettleOutcome, 'COMPLETE'>; readonly code: string | null } {
  // The analysis order refused it (an earlier item is open, or its exchange was abandoned): released uncounted.
  if (error instanceof CallHalfOrderError) return { outcome: 'RELEASE', code: null };
  const integrity = establishmentIntegrityReason(error);
  if (integrity !== null) return { outcome: 'INTEGRITY_FAILURE', code: code(integrity) };
  // A provider outage or rejection, a 429, a stale context twice, a transport failure: a counted retry (L5), settled
  // with its truthful class (INTEL-RECOVERY-01).
  if (error instanceof ConversationSemanticUnavailableError) return { outcome: 'PROVIDER_FAILURE', code: code(semanticFailureClass(error)) };
  return { outcome: 'PROVIDER_FAILURE', code: 'TRANSPORT' };
}
