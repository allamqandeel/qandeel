import { randomUUID } from 'node:crypto';
import { personCachePurge } from '../cognition/person-cache-purge';
import { currentAiUsageAttribution, currentKnowledgeEpoch, markKnowledgeChanged } from './ai-usage-attribution';
import { type Departure, departureOf, KNOWLEDGE_CHECK_FRESH_MS, runWithDeparture } from './provider-departure';
import {
  ABSENT_AI_USAGE,
  AI_MODEL_IDENTITY,
  AI_PROVIDER_OPERATION,
  type AiEmbeddingOperation,
  type AiFeatureFamily,
  type AiProcessingPath,
  type AiProvider,
  type AiProviderCallDescriptor,
  type AiProviderCallOutcome,
  type AiProviderOperation,
  type NormalizedAiUsage,
  aiProviderCallEndOutcome,
  type AiProviderCallEnd,
  type AiProviderCallTermination,
} from './ai-usage.types';

// AI-COST-01 - THE accounting boundary every production provider attempt passes through.
//
//   beginCall (durable PENDING intent) -> the external provider request -> settleCall (usage, rated in the database)
//
// The law it enforces:
//   1. No intent, no call. If the attempt cannot be attributed to an account, or its PENDING row cannot be written,
//      the provider is never contacted: the caller gets ONE error before any spend, which every adapter already maps
//      to its existing bounded "provider unavailable" outcome. There is no "ledger is down, call anyway" path.
//   2. One external attempt, one row. The id is fresh per attempt; a retry that contacts the provider again is a new
//      row (the database numbers it). Replaying the same settlement is idempotent in the database.
//   3. Unknown stays unknown. A failure, a missing usage object or an unreadable one settles as such; nothing is
//      padded with zero, and a crash between begin and settle leaves the row PENDING for the stale summary.
//   4. Accounting never changes the Product answer. Once the provider has answered, a settlement failure is retried
//      once and then made operationally visible; the answer is returned untouched. A provider error is re-thrown
//      exactly as it arrived.
//      The one exception is the person's own permission (0317): an answer that rests on what they have since withdrawn, deleted or
//      asked to forget is not returned.
//   5. Nothing private crosses it: no prompt, response, error text or user content - identities and numbers only.

export interface AiProviderCallBeginRecord {
  readonly callId: string;
  readonly userId: string;
  readonly sessionId: string | null;
  readonly sourceTurnId: string | null;
  readonly provider: AiProvider;
  readonly requestedModel: string;
  readonly operation: AiProviderOperation | AiEmbeddingOperation;
  readonly featureFamily: AiProviderCallDescriptor['featureFamily'];
  readonly processingPath: AiProcessingPath | null;
  /** S8A-04 CP2 (0175): the Shared World and its causing message, both or neither; never with a session or turn. */
  readonly sourceWorldId?: string;
  readonly sourceSharedMaterialId?: string;
  /** 0317: the permission number the request's material was read under; null: the stamp of its message. Absent for Shared World work. */
  readonly knowledgeEpoch?: number | null;
}

/** 0317: does what the request carries still stand, and the person's permission number now. */
export interface KnowledgeStands { readonly stands: boolean; readonly epoch: number | null }

export interface AiProviderCallSettleRecord {
  readonly callId: string;
  readonly userId: string;
  readonly knowledgeEpoch?: number | null;
  readonly outcome: AiProviderCallOutcome;
  readonly usage: NormalizedAiUsage;
  /** CTKL-01 (0214): the operation, when it is not the provider's one text operation (an embedding settles through v2). */
  readonly operation?: AiEmbeddingOperation;
  /** CTKL-01 (F-5, 0217): how an attempt that reached the provider ended; absent only for CANCELLED_BEFORE_PROVIDER. */
  readonly end?: AiProviderCallEnd;
}

/** The durable ledger (migration 0135, service-role channel). */
export interface AiProviderCallLedger {
  begin(record: AiProviderCallBeginRecord): Promise<KnowledgeStands | void>;
  settle(record: AiProviderCallSettleRecord): Promise<KnowledgeStands | void>;
}

/** Bounded, fail-soft operational signals. Labels are closed registries; never an id, a model string or a payload. */
export interface AiProviderCallAccountingSignals {
  recordAiProviderCallAccounting(stage: 'begin' | 'settle', outcome: 'success' | 'failure' | 'unattributed'): void;
  recordAiProviderCallSettlement(provider: AiProvider, featureFamily: AiProviderCallDescriptor['featureFamily'], outcome: AiProviderCallOutcome, usage: NormalizedAiUsage): void;
}

/** The correlation the request already holds (session / user turn), used only to fill a gap in the attribution. */
export type AiCorrelationReader = () => { readonly session_id?: string; readonly turn_id?: string } | undefined;

/**
 * Raised BEFORE any provider request when the accounting intent cannot be established. `status` 503 lets every
 * adapter's existing classification treat it as "provider unavailable"; it carries no detail of its own.
 */
export class AiProviderCallAccountingUnavailableError extends Error {
  readonly status = 503;
  constructor() {
    super('AI provider call accounting is unavailable; no provider request was started.');
    this.name = 'AiProviderCallAccountingUnavailableError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * 0317: the person withdrew, deleted or forgot something after the request's material was read. Raised BEFORE a request (none is
 * sent) or in place of its answer (which is dropped). An adapter classes it as "unavailable"; the work asks `knowledgeChanged()`.
 */
export class AiKnowledgeChangedError extends Error {
  readonly status = 503;
  constructor() {
    super('What the request rests on changed since it was read.');
    this.name = 'AiKnowledgeChangedError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** How old the permission's answer may be when the request leaves. Older (a slow answer, a stalled process), it is asked again. */
export { KNOWLEDGE_CHECK_FRESH_MS };

const COMPLETED_END: AiProviderCallEnd = Object.freeze({ termination: 'COMPLETED', outputReceived: false });

/**
 * Why a caller aborted its own attempt (the routers note it on their controller's signal before aborting): its deadline
 * (DEADLINE, FIRST_TOKEN) ends TIMED_OUT; the live call's speech budget (BOUND, RECOVERY-01 Task 9.1 v1.4) ends INCOMPLETE,
 * exactly as the provider's own output bound does; anything else - the person interrupting, the turn cancelled, the router
 * stopping a stream whose reply had already ended (MESSAGE_END) - ends CANCELLED.
 */
export type ProviderAbortNote = 'DEADLINE' | 'FIRST_TOKEN' | 'EXTERNAL' | 'BOUND' | 'MESSAGE_END';
const ABORT_NOTES = new WeakMap<AbortSignal, ProviderAbortNote>();

export function noteProviderAbortCause(signal: AbortSignal, cause: ProviderAbortNote): void {
  if (!ABORT_NOTES.has(signal)) ABORT_NOTES.set(signal, cause);
}

/** An error a transport throws for the provider's own declared failure (a stream `error` event). */
export class AiProviderReportedFailure extends Error {
  constructor() {
    super('The provider reported a failure.');
    this.name = 'AiProviderReportedFailure';
  }
}

const CALLER_STOPPED = new WeakSet<object>();

/** Marks an error the caller's own delta handler threw (the caller stopped the attempt); returns it unchanged. */
export function markCallerStopped(error: unknown): unknown {
  if (error !== null && typeof error === 'object') CALLER_STOPPED.add(error);
  return error;
}

/** The caller's abort, by its noted cause: its own deadline or first-token bound, or a cancellation. */
function abortTermination(signal: AbortSignal): AiProviderCallTermination {
  const note = ABORT_NOTES.get(signal);
  if (note === 'BOUND') return 'INCOMPLETE';
  return note === 'DEADLINE' || note === 'FIRST_TOKEN' ? 'TIMED_OUT' : 'CANCELLED';
}

/** How an attempt that threw ended: the caller's abort (its deadline or a cancellation), the provider's report, the transport. */
function thrownTermination(error: unknown, signal: AbortSignal | undefined): AiProviderCallTermination {
  if (error instanceof AiProviderReportedFailure) return 'PROVIDER_FAILED';
  if (error !== null && typeof error === 'object' && CALLER_STOPPED.has(error)) return 'CANCELLED';
  if (signal?.aborted) return abortTermination(signal);
  const name = (error as { name?: unknown } | null)?.name;
  if (typeof name === 'string' && /timeout/iu.test(name)) return 'TIMED_OUT';
  if (typeof name === 'string' && /abort/iu.test(name)) return 'CANCELLED';
  return 'TRANSPORT_FAILED';
}

function safelyTrue(read: () => boolean): boolean {
  try { return read() === true; } catch { return false; }
}

function abortedBeforeProvider(): Error {
  const error = new Error('The provider request was cancelled before it started.');
  error.name = 'AbortError';
  return error;
}

export class AiProviderCallAccounting {
  constructor(
    private readonly ledger: AiProviderCallLedger,
    private readonly signals?: AiProviderCallAccountingSignals,
    private readonly correlation: AiCorrelationReader = () => undefined,
    private readonly newCallId: () => string = randomUUID,
  ) {}

  private async stillStands(begin: AiProviderCallBeginRecord): Promise<boolean> {
    const again = await this.ledger.begin(begin);
    if (again?.stands === false) markKnowledgeChanged(again.epoch);
    return again?.stands !== false;
  }

  async track<T>(
    descriptor: AiProviderCallDescriptor,
    request: () => Promise<T>,
    readUsage: (value: T) => NormalizedAiUsage,
    signal?: AbortSignal,
    /**
     * How the returned value ended (CTKL-01 F-5: from the provider's own terminal signal - a value is never a success merely
     * because the transport returned it). Absent, a returned value COMPLETED.
     */
    endOf: (value: T) => AiProviderCallEnd = () => COMPLETED_END,
    /** Whether any answer text reached the caller so far (read when the attempt throws: a partial delivery). */
    outputReceived: () => boolean = () => false,
  ): Promise<T> {
    const attribution = currentAiUsageAttribution();
    if (!attribution) {
      this.signal('begin', 'unattributed');
      throw new AiProviderCallAccountingUnavailableError();
    }
    if (!AI_MODEL_IDENTITY.test(descriptor.requestedModel)) {
      this.signal('begin', 'failure');
      throw new AiProviderCallAccountingUnavailableError();
    }
    // Shared World work carries its own correlation; a Personal request correlation never fills it (0175 CHECK).
    const shared = attribution.sourceWorldId !== undefined;
    const correlation = shared ? undefined : safely(this.correlation);
    const callId = this.newCallId();
    const knowledgeEpoch = currentKnowledgeEpoch();
    const begin: AiProviderCallBeginRecord = {
        callId,
        userId: attribution.userId,
        sessionId: attribution.sessionId ?? correlation?.session_id ?? null,
        sourceTurnId: attribution.sourceTurnId ?? correlation?.turn_id ?? null,
        provider: descriptor.provider,
        requestedModel: descriptor.requestedModel,
        operation: descriptor.operation ?? AI_PROVIDER_OPERATION[descriptor.provider],
        featureFamily: descriptor.featureFamily,
        processingPath: attribution.processingPath ?? null,
        ...(shared ? { sourceWorldId: attribution.sourceWorldId, sourceSharedMaterialId: attribution.sourceSharedMaterialId } : { knowledgeEpoch }),
    };
    // The last thing before the request leaves (0317). The answer is the database's at one moment; so that no later change slips in
    // between, it is asked again - the same attempt, no second row - when it is not fresh, or this process has just heard of a change.
    let fresh = false;
    let departure: Departure | undefined;
    for (let asked = 0; asked < 3 && !fresh; asked += 1) {
      const [since, heard] = [performance.now(), personCachePurge.changesOf(attribution.userId)];
      let standing: KnowledgeStands | void;
      try {
        standing = await this.ledger.begin(begin);
      } catch {
        this.signal('begin', 'failure');
        throw new AiProviderCallAccountingUnavailableError();
      }
      if (standing?.stands === false) {
        markKnowledgeChanged(standing.epoch);
        // (an attempt recorded by an earlier asking never left)
        if (asked > 0) await this.settle(descriptor, { callId, userId: attribution.userId, outcome: 'CANCELLED_BEFORE_PROVIDER', usage: ABSENT_AI_USAGE, ...(descriptor.operation ? { operation: descriptor.operation } : {}) });
        throw new AiKnowledgeChangedError();
      }
      fresh = shared || (performance.now() - since <= KNOWLEDGE_CHECK_FRESH_MS && personCachePurge.changesOf(attribution.userId) === heard);
      // (0323) It is written to the network inside the time the database let it go for, or it asks once more: the same question, the same row.
      if (fresh && !shared) departure = departureOf(since, () => this.stillStands(begin));
    }
    this.signal('begin', 'success');

    const settle = (outcome: AiProviderCallOutcome, usage: NormalizedAiUsage, end?: AiProviderCallEnd) =>
      this.settle(descriptor, {
        callId, userId: attribution.userId, outcome: departure?.unsent ? 'CANCELLED_BEFORE_PROVIDER' : outcome, usage, ...(shared ? {} : { knowledgeEpoch }),
        ...(descriptor.operation ? { operation: descriptor.operation } : {}), ...(end && !departure?.unsent ? { end } : {}),
      });

    if (signal?.aborted || !fresh) {
      await settle('CANCELLED_BEFORE_PROVIDER', ABSENT_AI_USAGE);
      if (!fresh && !signal?.aborted) throw new AiProviderCallAccountingUnavailableError();
      throw abortedBeforeProvider();
    }
    const invoke = () => (departure ? runWithDeparture(departure, request) : request());
    let value: T;
    try {
      value = await invoke();
    } catch (error) {
      // A failed attempt may still have been billed; nothing says it was free, so its usage is unknown.
      await settle('FAILED', ABSENT_AI_USAGE, { termination: thrownTermination(error, signal), outputReceived: safelyTrue(outputReceived) });
      throw error;
    }
    let usage: NormalizedAiUsage;
    let end: AiProviderCallEnd;
    try {
      usage = readUsage(value);
    } catch {
      usage = ABSENT_AI_USAGE;
    }
    try {
      end = endOf(value);
    } catch {
      end = { termination: 'PROVIDER_FAILED', outputReceived: safelyTrue(outputReceived) };
    }
    // RECOVERY-01 Task 9.1 (T91-X1): a stream that came back without its terminal event AFTER the caller's own abort ended
    // because of that abort (the OpenAI SDK's iterator returns silently on an abort once the headers have arrived): its
    // row records the abort's cause (TIMED_OUT for a deadline or a first-token bound, CANCELLED otherwise), exactly as an
    // attempt that threw on the same abort - never UNTERMINATED, which stays the provider's own unexplained end.
    if (end.termination === 'UNTERMINATED' && signal?.aborted) end = { ...end, termination: abortTermination(signal) };
    let standing = await settle(aiProviderCallEndOutcome(end), usage, end);
    // The settlement did not answer: the one question it would have answered is asked by itself. The answer is not used unasked.
    if (standing === null && !shared) {
      try { standing = await this.ledger.begin(begin); } catch { standing = { stands: false, epoch: null }; }
    }
    if (standing && !standing.stands) {
      markKnowledgeChanged(standing.epoch);
      throw new AiKnowledgeChangedError();
    }
    return value;
  }

  private async settle(descriptor: AiProviderCallDescriptor, record: AiProviderCallSettleRecord): Promise<KnowledgeStands | void | null> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const standing = await this.ledger.settle(record);
        // An attempt that broke off after a change tells the work so too: what was never heard can be prepared again.
        if (record.outcome === 'FAILED' && standing?.stands === false) markKnowledgeChanged(standing.epoch);
        this.signal('settle', 'success');
        try {
          this.signals?.recordAiProviderCallSettlement(descriptor.provider, descriptor.featureFamily, record.outcome, record.usage);
        } catch { /* fail-soft */ }
        return standing;
      } catch { /* retried once below; the row stays PENDING (stale, unknown) if both fail */ }
    }
    this.signal('settle', 'failure');
    return null;
  }

  private signal(stage: 'begin' | 'settle', outcome: 'success' | 'failure' | 'unattributed'): void {
    try { this.signals?.recordAiProviderCallAccounting(stage, outcome); } catch { /* fail-soft */ }
  }
}

function safely<T>(read: () => T): T | undefined {
  try { return read(); } catch { return undefined; }
}
