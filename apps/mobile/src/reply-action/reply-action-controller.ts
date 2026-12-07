/**
 * RECOVERY-01 Task 9 (WP-D) — the reader's side of what QANDEEL's replies prepared: open it, or set it aside.
 *
 * The model proposed; the server validated and recorded it; here the READER decides. Opening asks the server what to open
 * (re-checked now) and hands that to the composition, which opens it through the existing surface only — where every
 * invitation, draft, Replay or export keeps its own confirmation. Nothing is opened without the reader's tap, and an
 * action set aside is not offered again.
 *
 * The local state is per prepared action (its exchange's user turn), for this generation only; the server's recorded
 * state is the truth on the next read.
 */
import type { ReplyActionApiClient, ReplyActionOpenOutcome } from '../runtime-entry';

export type ReplyActionLocalState = 'OPENING' | 'OPENED' | 'DISMISSED' | 'NOT_AVAILABLE' | 'FAILED';

export type ReplyActionTarget = Extract<ReplyActionOpenOutcome, { readonly kind: 'OPEN' }>;

export interface ReplyActionController {
  /** The local state of one prepared action (undefined: nothing happened to it here). */
  stateOf(sourceTurnId: string): ReplyActionLocalState | undefined;
  /** Changes whenever any local state changes (for `useSyncExternalStore`). */
  getVersion(): number;
  /**
   * Binds what opens a surface now (the composition's current surfaces), replacing the one bound before; null unbinds.
   * Without one, an opened answer is said to be not available here, and nothing is opened.
   */
  bindExecute(execute: ((target: ReplyActionTarget) => boolean) | null): void;
  subscribe(listener: () => void): () => void;
  open(sourceTurnId: string): void;
  dismiss(sourceTurnId: string): void;
}

export interface ReplyActionControllerOptions {
  readonly api: Pick<ReplyActionApiClient, 'open' | 'dismiss'>;
  /**
   * Opens what the server answered, through the existing surfaces. Called once per successful open; false when this
   * device has no such surface now (it is then said to be not available, and nothing is opened).
   */
  readonly execute?: (target: ReplyActionTarget) => boolean;
  readonly isCurrent: () => boolean;
}

export function createReplyActionController({ api, execute, isCurrent }: ReplyActionControllerOptions): ReplyActionController {
  let current: ((target: ReplyActionTarget) => boolean) | null = execute ?? null;
  const states = new Map<string, ReplyActionLocalState>();
  const listeners = new Set<() => void>();
  let version = 0;

  function set(sourceTurnId: string, state: ReplyActionLocalState): void {
    states.set(sourceTurnId, state);
    version += 1;
    for (const listener of Array.from(listeners)) listener();
  }

  return {
    stateOf: (sourceTurnId) => states.get(sourceTurnId),
    getVersion: () => version,
    bindExecute(next) {
      current = next;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open(sourceTurnId) {
      if (!isCurrent() || states.get(sourceTurnId) === 'OPENING') return;
      set(sourceTurnId, 'OPENING');
      void api.open(sourceTurnId).then(
        (outcome) => {
          if (!isCurrent()) return;
          if (outcome.kind === 'OPEN') {
            set(sourceTurnId, current !== null && current(outcome) ? 'OPENED' : 'NOT_AVAILABLE');
            return;
          }
          set(sourceTurnId, outcome.kind === 'NOT_AVAILABLE_NOW' ? 'NOT_AVAILABLE'
            : outcome.kind === 'DISMISSED' || outcome.kind === 'GONE' ? 'DISMISSED' : 'FAILED');
        },
        () => {
          if (isCurrent()) set(sourceTurnId, 'FAILED');
        },
      );
    },
    dismiss(sourceTurnId) {
      if (!isCurrent() || states.get(sourceTurnId) === 'OPENING') return;
      // Set aside at once; a refusal to record it shows the failure line and the action again.
      set(sourceTurnId, 'DISMISSED');
      void api.dismiss(sourceTurnId).then(
        (held) => {
          if (isCurrent() && !held) set(sourceTurnId, 'FAILED');
        },
        () => {
          if (isCurrent()) set(sourceTurnId, 'FAILED');
        },
      );
    },
  };
}
