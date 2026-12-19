import { AsyncLocalStorage } from 'node:async_hooks';

// PROD-SEC-02 - the request-scoped foreground work context of ONE createTurn request.
//
// It carries two things and decides neither of them:
//
//   1. The work DEADLINE. Once it has passed, no NEW foreground provider call may start for this request:
//      every foreground provider checks `assertForegroundProviderBudget()` immediately before it would open a
//      provider request. A call already in flight keeps its own bounded provider timeout. Nothing races a timer
//      against running work, and nothing is fabricated when work stops: the reply path fails its turn through
//      the existing canonical failure, and the post-finalization semantic phase stays retryable.
//
//   2. The handle of the database work lease (migration 0131) this request holds for a user turn. The bound
//      itself - how many turns of one session and of one user may do foreground work at once - is owned by the
//      database under a per-user lock (`begin_conversation_turn_work_v1`), so it holds across every API
//      instance. This context only remembers which lease it holds, so the generation and semantic phases of the
//      same exchange share ONE lease, and returns it when the request ends. A crashed request's lease expires
//      in the database on its own. Every grant is also charged, durably, to the user's rolling work-start budget,
//      so retrying the same exchange request after request stops too; because one request holds one lease per
//      exchange, one request is charged once, and a canonical replay that needs no provider never asks at all.
//
// Outside a scope (background and post-response work, tools and specs that drive the orchestrator directly)
// both checks are inert: those paths are bounded by their own budgets, and the only production foreground entry,
// `ConversationService.createTurn`, always opens a scope.

/** The engineering default for one createTurn request's foreground work, and its hard bounds. */
export const FOREGROUND_TURN_WORK_DEADLINE_DEFAULT_MS = 90_000;
export const FOREGROUND_TURN_WORK_DEADLINE_MIN_MS = 30_000;
/**
 * The ceiling is not tunable upwards: the database work lease lasts the frozen 120-second foreground lease
 * (`foreground_generation_lease_interval_v1`), and the deadline must leave room inside it for the last provider
 * call already in flight (at most 10 s) and the final commits, so a lease can never expire under live work.
 */
export const FOREGROUND_TURN_WORK_DEADLINE_MAX_MS = 90_000;

/** `CONVERSATION_TURN_WORK_DEADLINE_MS`, validated and clamped. A malformed value falls back to the default. */
export function foregroundTurnWorkDeadlineMs(environment: NodeJS.ProcessEnv = process.env): number {
  const raw = environment.CONVERSATION_TURN_WORK_DEADLINE_MS;
  if (raw === undefined || !/^[0-9]{1,9}$/u.test(raw)) return FOREGROUND_TURN_WORK_DEADLINE_DEFAULT_MS;
  return Math.min(FOREGROUND_TURN_WORK_DEADLINE_MAX_MS, Math.max(FOREGROUND_TURN_WORK_DEADLINE_MIN_MS, Number(raw)));
}

/** Thrown BEFORE a provider request is opened once the request's foreground deadline has passed. */
export class ForegroundTurnDeadlineExceededError extends Error {
  constructor() {
    super('The foreground turn work deadline is exhausted; no new provider call is started.');
    this.name = 'ForegroundTurnDeadlineExceededError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** The database's answer to "may this request start foreground work for this user turn?". */
export type ForegroundTurnWorkBegin =
  | { readonly outcome: 'GRANTED'; readonly leaseId: string }
  /** Another live request already holds this turn's work lease: never start a second copy of the same work. */
  | { readonly outcome: 'IN_PROGRESS' }
  /** The session or the user is at its foreground work bound, or the user has spent its work-start budget. */
  | { readonly outcome: 'LIMITED' };

export interface ForegroundTurnWorkGate {
  begin(sessionId: string, userTurnId: string): Promise<ForegroundTurnWorkBegin>;
  end(userTurnId: string, leaseId: string): Promise<void>;
}

/** What a caller learns from `enterForegroundTurnWork`; `UNSCOPED` means no foreground scope is open. */
export type ForegroundTurnWorkEntry = 'GRANTED' | 'IN_PROGRESS' | 'LIMITED' | 'UNSCOPED';

interface ForegroundTurnWorkScope {
  readonly deadlineAt: number;
  readonly now: () => number;
  readonly gate: ForegroundTurnWorkGate;
  /** user turn id -> lease id, for the leases this request holds. */
  readonly held: Map<string, string>;
}

const scopes = new AsyncLocalStorage<ForegroundTurnWorkScope>();

/** Runs one createTurn request inside its foreground scope and returns every lease it took, however it ends. */
export async function runForegroundTurnWork<T>(
  gate: ForegroundTurnWorkGate,
  deadlineMs: number,
  work: () => Promise<T>,
  now: () => number = Date.now,
): Promise<T> {
  const scope: ForegroundTurnWorkScope = { deadlineAt: now() + deadlineMs, now, gate, held: new Map() };
  try {
    return await scopes.run(scope, work);
  } finally {
    for (const [userTurnId, leaseId] of scope.held) {
      // Best effort: a lease that cannot be returned expires in the database, so a failed release can only ever
      // shorten the bound's slack, never widen it, and never fail the answer the request already has.
      await gate.end(userTurnId, leaseId).catch(() => undefined);
    }
  }
}

/**
 * Called by every foreground provider immediately before it opens a provider request.
 *
 * ISR-01 Stage 2 (P-2): `reserveMs` is the longest the work about to start can take. Work that could not END inside the
 * request's deadline is refused before it starts - the same refusal, raised earlier - so a long call (the unified
 * interpretation: tens of seconds, with one re-ask) can never carry the request past its deadline. Zero (every caller
 * before P-2): unchanged, only a deadline that has already passed refuses.
 */
export function assertForegroundProviderBudget(reserveMs = 0): void {
  const scope = scopes.getStore();
  if (scope && scope.now() + Math.max(0, reserveMs) >= scope.deadlineAt) throw new ForegroundTurnDeadlineExceededError();
}

/**
 * Guards a lazy semantic-provider binding at the seam the semantic chain already uses. The provider classes
 * themselves stay byte-identical (their frozen contracts forbid edits and new imports): every method the chain
 * calls on `binding.provider` first checks the deadline, then delegates unchanged. A refusal is an ordinary
 * rejected promise, raised before the provider is entered, so no provider request is ever opened after the
 * deadline - and any method a provider gains later is guarded too, because nothing here names a method.
 */
export function guardForegroundBinding<B extends { readonly provider: object }>(factory: () => B): () => B {
  return () => {
    const binding = factory();
    const provider = new Proxy(binding.provider, {
      get(target, key, receiver) {
        const value: unknown = Reflect.get(target, key, receiver);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          try {
            assertForegroundProviderBudget();
          } catch (error) {
            return Promise.reject(error);
          }
          return (value as (...parameters: unknown[]) => unknown).apply(target, args);
        };
      },
    });
    return { ...binding, provider };
  };
}

/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221): the id of the work lease THIS request holds for the user turn, or null (outside a
 * scope, or no lease taken). Read-only: the durable recovery of a failed establishment names it so the database passes
 * over the caller's own lease when it asks whether another request of the session is still working (IN_PROGRESS).
 */
export function heldForegroundTurnWorkLease(userTurnId: string): string | null {
  return scopes.getStore()?.held.get(userTurnId) ?? null;
}

/**
 * Asks the database for this user turn's work lease before the first provider-bearing step of the exchange
 * (the generation claim, or the post-finalization semantic walk of an exchange that is not yet established).
 * A lease this request already holds is reused, so one exchange never counts twice.
 */
export async function enterForegroundTurnWork(sessionId: string, userTurnId: string): Promise<ForegroundTurnWorkEntry> {
  const scope = scopes.getStore();
  if (!scope) return 'UNSCOPED';
  if (scope.held.has(userTurnId)) return 'GRANTED';
  const begun = await scope.gate.begin(sessionId, userTurnId);
  if (begun.outcome === 'GRANTED') scope.held.set(userTurnId, begun.leaseId);
  return begun.outcome;
}
