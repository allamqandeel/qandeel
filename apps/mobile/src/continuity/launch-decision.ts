/**
 * R3 WP3 (contract v2 §5.1) — which conversation the app opens. One pure function, and no clock in it.
 *
 *   the app was still running (its screen was closed and opened again)   the same conversation
 *   a new opening with unfinished work in the last conversation         the same conversation
 *   any other new opening                                                 a new, empty conversation
 *
 * A notification or a link is not decided here: it opens its own conversation through the ordinary switch.
 */
import type { ContinuityState } from './continuity-store';

export type LaunchDecision =
  /** A conversation with a record. */
  | { readonly kind: 'OPEN'; readonly sessionId: string }
  /** A new conversation whose record was asked for before the app closed: asked again, under the same id. */
  | { readonly kind: 'FINISH_START'; readonly sessionId: string }
  /** A new conversation, on this phone only. */
  | { readonly kind: 'EMPTY'; readonly sessionId: string };

export interface LaunchFacts {
  readonly held: ContinuityState;
  /** The conversation open in this same running app, if its screen was only closed, and whether it has a record. */
  readonly stillRunning: { readonly sessionId: string; readonly started: boolean } | null;
  /** Conversations with a recording not sent yet, or sent and not answered yet, on this phone. */
  readonly voiceWork: ReadonlySet<string>;
  readonly newId: () => string;
}

const hasWork = ({ held, voiceWork }: LaunchFacts, sessionId: string): boolean => {
  const work = held.work[sessionId];
  return voiceWork.has(sessionId) || held.away === sessionId || (work !== undefined && (work.draft.trim() !== '' || work.unsent.length > 0));
};

export function decideLaunch(facts: LaunchFacts): LaunchDecision {
  const { held, stillRunning } = facts;
  if (stillRunning !== null) {
    if (stillRunning.started) return { kind: 'OPEN', sessionId: stillRunning.sessionId };
    const requested = held.notStarted?.sessionId === stillRunning.sessionId && held.notStarted.requested;
    return { kind: requested ? 'FINISH_START' : 'EMPTY', sessionId: stillRunning.sessionId };
  }
  const last = held.lastOpen;
  if (last !== null && last !== held.notStarted?.sessionId && hasWork(facts, last)) return { kind: 'OPEN', sessionId: last };
  // The one new conversation of this account, with whatever was written in it; otherwise another.
  if (held.notStarted === null || (held.notStarted.requested && !hasWork(facts, held.notStarted.sessionId))) return { kind: 'EMPTY', sessionId: facts.newId() };
  return { kind: held.notStarted.requested ? 'FINISH_START' : 'EMPTY', sessionId: held.notStarted.sessionId };
}

/** The conversation open while this app runs. It lives and ends with the process, so a new opening never finds it. */
export interface ProcessMemory {
  current: { readonly owner: string; readonly sessionId: string; readonly started: boolean } | null;
}

export const PROCESS_MEMORY: ProcessMemory = { current: null };
