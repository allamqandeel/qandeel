/**
 * ISR-01 S1-D — one confirmed deletion, retried with the SAME command id until it settles.
 *
 * The person confirms once; the client mints ONE command id for that deletion (`topics` / `readings` / `conversations`
 * and the item's id) and sends it. When the answer does not settle it (UNAVAILABLE, UNAUTHENTICATED: not known to have
 * happened), the id is kept and a retry of the same deletion sends it again, so the server applies it at most once. When
 * the answer settles it (deleted, already deleted, gone, or refused as malformed) the id is released. Held in memory for
 * one runtime generation only; nothing is persisted.
 */
import type { UnderstandingDeletionOutcome, UnderstandingDeletionTarget } from '../runtime-entry';

/** What a surface needs: the item is gone (deleted, already deleted, or not the person's / no longer exists), or not. */
export type UnderstandingDeletionResult = 'DELETED' | 'FAILED';

export type UnderstandingDeletionSend = (target: UnderstandingDeletionTarget, id: string, commandId: string) => Promise<UnderstandingDeletionOutcome>;

export interface UnderstandingDeletionCommands {
  /** Send the deletion of `id`, reusing the command id of an earlier unsettled attempt at the same deletion. */
  delete(target: UnderstandingDeletionTarget, id: string, send: UnderstandingDeletionSend | undefined): Promise<UnderstandingDeletionResult>;
}

/** A UUID v4, from the platform's random source where there is one. Never a credential; carries no data. */
export function mintDeletionCommandId(): string {
  const bytes = new Uint8Array(16);
  const source = (globalThis as { crypto?: { getRandomValues?: (b: Uint8Array) => Uint8Array } }).crypto;
  if (typeof source?.getRandomValues === 'function') source.getRandomValues(bytes);
  else for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createUnderstandingDeletionCommands(newCommandId: () => string = mintDeletionCommandId): UnderstandingDeletionCommands {
  const pending = new Map<string, string>();
  return {
    async delete(target, id, send) {
      if (send === undefined) return 'FAILED';
      const key = `${target}:${id}`;
      const commandId = pending.get(key) ?? newCommandId();
      pending.set(key, commandId);
      let outcome: UnderstandingDeletionOutcome;
      try {
        outcome = await send(target, id, commandId);
      } catch {
        return 'FAILED';
      }
      switch (outcome.kind) {
        case 'DELETED':
        case 'NOT_FOUND':
          pending.delete(key);
          return 'DELETED';
        case 'INVALID':
          pending.delete(key);
          return 'FAILED';
        default:
          // Not known to have happened: the SAME id on the person's retry.
          return 'FAILED';
      }
    },
  };
}
