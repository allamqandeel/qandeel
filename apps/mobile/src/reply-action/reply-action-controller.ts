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
 *
 * v1.2 (FIX-1): a standing preference a reply PROPOSED changes nothing until the reader saves it here; saving applies it
 * through the existing authority (on the server, once, never over a newer Settings choice), and what each one now is is
 * the server's answer — never assumed. Setting it aside changes nothing.
 */
import type { ConversationReplyPreference, ReplyActionApiClient, ReplyActionOpenOutcome } from '../runtime-entry';

export type ReplyActionLocalState = 'OPENING' | 'OPENED' | 'DISMISSED' | 'NOT_AVAILABLE' | 'FAILED';

export type ReplyActionTarget = Extract<ReplyActionOpenOutcome, { readonly kind: 'OPEN' }>;

/** v1.2 (FIX-1): the reader's decision on a reply's proposed preferences, here. */
export type ReplyPreferenceLocalState =
  | { readonly state: 'SAVING' | 'DISMISSED' | 'FAILED' }
  | { readonly state: 'SETTLED'; readonly preferences: readonly ConversationReplyPreference[] };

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
  /** v1.2 (FIX-1): the local state of one reply's proposed preferences (undefined: nothing happened to them here). */
  preferencesOf(sourceTurnId: string): ReplyPreferenceLocalState | undefined;
  savePreferences(sourceTurnId: string): void;
  dismissPreferences(sourceTurnId: string): void;
}

export interface ReplyActionControllerOptions {
  readonly api: Pick<ReplyActionApiClient, 'open' | 'dismiss'> & Partial<Pick<ReplyActionApiClient, 'settlePreferences'>>;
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
  const preferenceStates = new Map<string, ReplyPreferenceLocalState>();
  const listeners = new Set<() => void>();
  let version = 0;

  function changed(): void {
    version += 1;
    for (const listener of Array.from(listeners)) listener();
  }

  function set(sourceTurnId: string, state: ReplyActionLocalState): void {
    states.set(sourceTurnId, state);
    changed();
  }

  function setPreferences(sourceTurnId: string, state: ReplyPreferenceLocalState): void {
    preferenceStates.set(sourceTurnId, state);
    changed();
  }

  function settle(sourceTurnId: string, decision: 'confirm' | 'dismiss'): void {
    if (!isCurrent() || preferenceStates.get(sourceTurnId)?.state === 'SAVING') return;
    const settlePreferences = api.settlePreferences?.bind(api);
    if (settlePreferences === undefined) { setPreferences(sourceTurnId, { state: 'FAILED' }); return; }
    // Saving waits for the server's answer (nothing is said to be saved before it); setting aside is shown at once.
    setPreferences(sourceTurnId, decision === 'confirm' ? { state: 'SAVING' } : { state: 'DISMISSED' });
    void settlePreferences(sourceTurnId, decision).then(
      (outcome) => {
        if (!isCurrent()) return;
        if (outcome.kind === 'SETTLED') setPreferences(sourceTurnId, { state: 'SETTLED', preferences: outcome.preferences });
        else setPreferences(sourceTurnId, outcome.kind === 'GONE' ? { state: 'DISMISSED' } : { state: 'FAILED' });
      },
      () => {
        if (isCurrent()) setPreferences(sourceTurnId, { state: 'FAILED' });
      },
    );
  }

  return {
    stateOf: (sourceTurnId) => states.get(sourceTurnId),
    preferencesOf: (sourceTurnId) => preferenceStates.get(sourceTurnId),
    savePreferences: (sourceTurnId) => settle(sourceTurnId, 'confirm'),
    dismissPreferences: (sourceTurnId) => settle(sourceTurnId, 'dismiss'),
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
