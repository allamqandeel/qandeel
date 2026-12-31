/**
 * R3 WP3 (`QAN-BL-CONV-02`, contract v2 §5.1) — whether this runtime's conversation has a record on the server yet.
 *
 * A new conversation begins on the phone alone: its id is minted here and nothing is asked of the server until the person
 * writes, records or calls. The first of them calls `ensure()`, which creates the record under that same id. The creation
 * is idempotent (migration 0197, the id is its own request identity), so an unanswered attempt is simply asked again and
 * can never make a second record.
 */
import type { ConversationSessionOutcome } from '../conversation/conversation-session-api';

export interface SessionStart {
  started(): boolean;
  /** True once the record exists. Concurrent callers share one request; a failed one may be asked again. */
  ensure(): Promise<boolean>;
  /** Called once, when the record comes to exist after this runtime was built. */
  onStarted(listener: () => void): void;
}

/** The conversation already exists: opened, resumed or recovered. */
export const SESSION_ALREADY_STARTED: SessionStart = Object.freeze({
  started: () => true,
  ensure: async () => true,
  onStarted: () => undefined,
});

export function createSessionStart(sessionId: string, create: () => Promise<ConversationSessionOutcome>, isCurrent: () => boolean): SessionStart {
  let started = false;
  let creating: Promise<boolean> | null = null;
  const listeners: (() => void)[] = [];
  return {
    started: () => started,
    ensure() {
      if (started) return Promise.resolve(true);
      creating ??= create().then(
        (outcome) => outcome.kind === 'CREATED' && outcome.session.sessionId.toLowerCase() === sessionId.toLowerCase(),
        () => false,
      ).then((created) => {
        creating = null;
        if (!created || !isCurrent()) return false;
        started = true;
        for (const listener of listeners.splice(0)) listener();
        return true;
      });
      return creating;
    },
    onStarted(listener) {
      if (!started) listeners.push(listener);
    },
  };
}
