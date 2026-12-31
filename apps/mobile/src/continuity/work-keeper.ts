/**
 * R3 WP3 — keeps ONE conversation's unsent words on the phone as they change: a sent message at once, typing after a short
 * pause (and at once when the app leaves the front or the conversation is left).
 */
import type { UnfinishedWork } from './continuity-store';

export const DRAFT_SAVE_DELAY_MS = 400;

export interface WorkKeeper {
  changed(work: UnfinishedWork): void;
  flush(): void;
}

export function createWorkKeeper(held: UnfinishedWork | null, save: (work: UnfinishedWork) => void, delayMs: number = DRAFT_SAVE_DELAY_MS): WorkKeeper {
  let waiting: UnfinishedWork | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let kept: UnfinishedWork | null = held;
  const flush = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (waiting === null) return;
    kept = waiting;
    waiting = null;
    save(kept);
  };
  const keysOf = (work: UnfinishedWork | null) => (work === null ? '' : work.unsent.map((message) => message.key).join(' '));
  return {
    changed(work) {
      const sent = keysOf(work) !== keysOf(waiting ?? kept);
      waiting = work;
      if (sent) flush();
      else timer ??= setTimeout(flush, delayMs);
    },
    flush,
  };
}
