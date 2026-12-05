// CTKL-01 Analysis Execution Architecture (AEA, M1 + S2; Product Owner decision "Live Intelligence & Analysis Execution
// Recovery", 2026-12-05): the session semantic lease covers post-response PROTECTED WRITES only, never provider computation.
//
// The only way post-response work can fail a live analysis half's commit is by advancing the Session Semantic Clock's
// same-SP event sequence (the half's stale token 1). The post-response writes that advance it are short single-RPC
// transactions with no provider call inside. So each of them - and nothing else - runs inside a SHORT session write lease
// (migration 0220 `server_acquire_session_semantic_write_lease_v1`: 0191's acquire rule, holder kind POST_RESPONSE, a 15 s
// lease), taken right before the RPC and released right after it, and only when the session needs it (a live call or open
// call-analysis items; NOT_REQUIRED for a text session, as in 0191).
//
// The scope is opened by the post-response consumer around ONE dispatch (`runWithPostResponseSession`); it names the
// subject's user and session and carries the service-role transport. Outside a scope `withSessionWriteLease` is a
// pass-through (nothing else in the API writes through these call sites on a session the worker analyses).
//   - ACQUIRED: the write runs, then the lease is released by its holder (errors swallowed: the short lease lapses).
//   - NOT_REQUIRED / NOT_FOUND: the write runs, and NOT_REQUIRED is remembered for the rest of this one dispatch (a call
//     starting mid-execution can at most cost the worker one paid re-evaluation - stated in the design).
//   - BUSY: the call itself reserved the next turn of the lease (0191's reservation, which the worker's claim honours);
//     the guard waits with bounded, jittered backoff (50 ms doubling to 1 s). The worker holds the lease for one item at
//     most (its 120 s item lease lapses if it dies), so the wait is structurally bounded; after the 150 s ceiling the guard
//     releases its OWN reservation (S2: `server_release_session_semantic_lease_v1` is fenced by the holder) and throws - a
//     genuine failure, handled by the existing ledger policy.
//   - anything else: throws.
// Nothing here reads or logs content: the RPCs carry identifiers only.

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';

export const SESSION_WRITE_LEASE_POLICY = Object.freeze({ waitCeilingMs: 150_000, firstBackoffMs: 50, maxBackoffMs: 1_000 });

/** The service-role channel the lease RPCs go through (the one the background permits use). */
export type SessionWriteLeaseTransport = Pick<SupabaseServiceRoleApiService, 'rpc'>;
export const SESSION_WRITE_LEASE_TRANSPORT = Symbol('SESSION_WRITE_LEASE_TRANSPORT');

export interface PostResponseSessionScope {
  readonly userId: string;
  readonly sessionId: string;
  readonly transport: SessionWriteLeaseTransport;
}

interface ScopeState extends PostResponseSessionScope {
  /** Set once an acquire answered NOT_REQUIRED (or NOT_FOUND) in this dispatch. */
  notRequired: boolean;
}

const scopes = new AsyncLocalStorage<ScopeState>();

/** Runs one post-response dispatch with its subject's session named for the protected writes inside it. */
export function runWithPostResponseSession<T>(scope: PostResponseSessionScope, work: () => Promise<T>): Promise<T> {
  return scopes.run({ userId: scope.userId, sessionId: scope.sessionId, transport: scope.transport, notRequired: false }, work);
}

export class SessionWriteLeaseTimeoutError extends Error {
  constructor() { super('POST_RESPONSE_SESSION_WRITE_LEASE_TIMEOUT'); }
}

/** Runs one clock-advancing post-response write RPC inside the session write lease when the session needs one. */
export async function withSessionWriteLease<T>(work: () => Promise<T>): Promise<T> {
  const scope = scopes.getStore();
  if (!scope || scope.notRequired) return work();
  const holder = randomUUID();
  const started = Date.now();
  let backoff: number = SESSION_WRITE_LEASE_POLICY.firstBackoffMs;
  for (;;) {
    const rows = await scope.transport.rpc<Array<{ outcome?: unknown }>>('server_acquire_session_semantic_write_lease_v1', {
      p_user_id: scope.userId, p_session_id: scope.sessionId, p_holder: holder,
    });
    const outcome = Array.isArray(rows) && rows.length === 1 ? rows[0]?.outcome : undefined;
    if (outcome === 'ACQUIRED') {
      try {
        return await work();
      } finally {
        await release(scope, holder);
      }
    }
    // NOT_FOUND: the session is not this subject's; the write's own guards refuse whatever does not belong to it.
    if (outcome === 'NOT_REQUIRED' || outcome === 'NOT_FOUND') {
      scope.notRequired = true;
      return work();
    }
    if (outcome !== 'BUSY') throw new Error('POST_RESPONSE_SESSION_WRITE_LEASE_UNKNOWN_OUTCOME');
    if (Date.now() - started >= SESSION_WRITE_LEASE_POLICY.waitCeilingMs) {
      await release(scope, holder);
      throw new SessionWriteLeaseTimeoutError();
    }
    await new Promise<void>((resolve) => setTimeout(resolve, Math.round(backoff * (0.5 + Math.random() / 2))));
    backoff = Math.min(SESSION_WRITE_LEASE_POLICY.maxBackoffMs, backoff * 2);
  }
}

/** Fenced by the holder: drops only this holder's lease and only this holder's reservation. A failure lets the lease lapse. */
async function release(scope: ScopeState, holder: string): Promise<void> {
  try {
    await scope.transport.rpc('server_release_session_semantic_lease_v1', { p_session_id: scope.sessionId, p_holder: holder });
  } catch {
    // The short lease (and a reservation) lapses in the database.
  }
}
