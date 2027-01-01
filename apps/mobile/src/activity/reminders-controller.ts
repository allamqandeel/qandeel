/**
 * R3 WP5 (QAN-BL-NOTIF-03) — the reader's waiting reminders, for ONE runtime generation: read when Activity opens, and one of them cancelled after the reader
 * confirmed it. Nothing is edited here before the server answered: after every answer the list is read again. They are made and changed in conversation.
 */
import type { ReminderCancelOutcome, RemindersOutcome, WaitingReminder } from '../runtime-entry';

export interface RemindersTransport {
  readReminders(): Promise<RemindersOutcome>;
  cancelReminder(reminder: WaitingReminder): Promise<ReminderCancelOutcome>;
}

export type RemindersNotice = 'CANCELLED' | 'CHANGED' | 'GONE' | 'UNCONFIRMED' | null;

export interface RemindersState {
  readonly status: 'IDLE' | 'LOADING' | 'READY' | 'UNAVAILABLE';
  /** Soonest first, as the server returned them. */
  readonly reminders: readonly WaitingReminder[];
  readonly cancelling: string | null;
  readonly notice: RemindersNotice;
}

export interface RemindersController {
  getState(): RemindersState;
  subscribe(listener: () => void): () => void;
  /** Activity opened, or the reader asked again. */
  open(): void;
  cancel(reminder: WaitingReminder): Promise<void>;
  retire(): void;
}

const IDLE: RemindersState = Object.freeze<RemindersState>({ status: 'IDLE', reminders: [], cancelling: null, notice: null });

export function createRemindersController({ transport, isCurrent }: { readonly transport: RemindersTransport; readonly isCurrent: () => boolean }): RemindersController {
  let state = IDLE;
  let retired = false;
  let latest = 0;
  const listeners = new Set<() => void>();
  const publish = (next: RemindersState) => {
    if (retired || !isCurrent()) return;
    state = next;
    for (const listener of Array.from(listeners)) listener();
  };

  async function read(): Promise<void> {
    const ticket = ++latest;
    const outcome = await transport.readReminders();
    if (ticket !== latest) return;
    publish(outcome.kind === 'READ' ? { ...state, status: 'READY', reminders: outcome.reminders } : { ...state, status: 'UNAVAILABLE', reminders: [] });
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    open() {
      // (as the feed: what was read before may hold words the reader has asked to forget since)
      publish({ ...state, status: 'LOADING', reminders: [], notice: null });
      void read();
    },
    async cancel(reminder) {
      if (state.cancelling !== null) return;
      publish({ ...state, cancelling: reminder.id, notice: null });
      const outcome = await transport.cancelReminder(reminder);
      await read();
      publish({ ...state, cancelling: null, notice: outcome.kind });
    },
    retire() {
      retired = true;
      listeners.clear();
    },
  };
}
