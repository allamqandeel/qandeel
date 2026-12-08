/**
 * RECOVERY-01 Task 9.1 (R-7) — the iOS Targeted Gate's account of the call FROM THE APP. VALIDATION ONLY: the S8B-06 CP3
 * proof root (`S806Cp3ProofRoot.tsx`) mounts it beside the call commands; no Product module imports this file, and only
 * the proof build (`select-s806cp3-proof-entry.mjs`) mounts that root.
 *
 * The app logs nothing of its own on the call path (by design), so the gate's client log could never tell what the app
 * decided when a call did not start or ended. The proof server records the server's side (its lifecycle signals, its
 * closes and losses); this trace adds the app's: each change of the session's CallOwner — its stage, its notice, whether
 * the end was one the person did not choose — posted to the proof server on the simulator's own loopback
 * (`POST /proof/call/trace`), in order, with the phone's clock. Closed enumerations only: never a person, a word or a byte.
 * Nothing waits on it: a request that fails is dropped, and the call never notices.
 */
import type { CallOwner, CallOwnerState } from '../../call';
import { PROOF_CALL_COMMANDS_BASE } from './s806cp3-call-commands';

export interface ProofCallTraceOptions {
  /** The current session's CallOwner, read on each check (null when no session runtime is READY). */
  readonly owner: () => CallOwner | null;
  readonly fetch?: (url: string, init: { method: string }) => Promise<unknown>;
  readonly now?: () => number;
  /** How often the owner's identity is re-read (a local read; nothing is asked of the network). */
  readonly ownerCheckMs?: number;
}

/** The traced part of the owner's state: what the app decided, never what was said. */
export function traceOf(state: CallOwnerState): { readonly stage: string; readonly notice: string; readonly stopped: 'YES' | 'NO' } {
  return { stage: state.stage, notice: state.notice ?? 'NONE', stopped: state.record?.stopped === true ? 'YES' : 'NO' };
}

/** Follows the session's CallOwner and posts each change of its traced state, in order, until the returned stop is called. */
export function followProofCallTrace(options: ProofCallTraceOptions): () => void {
  const fetch: NonNullable<ProofCallTraceOptions['fetch']> = options.fetch ?? ((url, init) => globalThis.fetch(url, init));
  const now = options.now ?? Date.now;
  let stopped = false;
  let owner: CallOwner | null = null;
  let unsubscribe: (() => void) | null = null;
  let last = '';
  let seq = 0;
  let sending: Promise<void> = Promise.resolve();

  const post = () => {
    if (stopped || owner === null) return;
    const t = traceOf(owner.getState());
    const key = `${t.stage}|${t.notice}|${t.stopped}`;
    if (key === last) return;
    last = key;
    seq += 1;
    const url = `${PROOF_CALL_COMMANDS_BASE}/proof/call/trace?seq=${seq}&stage=${t.stage}&notice=${t.notice}&stopped=${t.stopped}&at=${now()}`;
    sending = sending.then(() => fetch(url, { method: 'POST' })).then(() => undefined, () => undefined);
  };
  const check = () => {
    if (stopped) return;
    const current = options.owner();
    if (current === owner) return;
    unsubscribe?.();
    owner = current;
    unsubscribe = owner === null ? null : owner.subscribe(post);
    post();
  };
  check();
  const timer = setInterval(check, options.ownerCheckMs ?? 1000);
  return () => {
    stopped = true;
    clearInterval(timer);
    unsubscribe?.();
  };
}
