/**
 * RECOVERY-01 Task 9 v1.1 (D-T9-1) — the reader's kept Shared World suggestions: what QANDEEL suggested for a World (a
 * name and a purpose the reader edited), kept on the server with the invitation the reader sent, until the World exists.
 *
 *   WAITING  the invitation has not produced a World the reader is in (pending, declined, cancelled, expired - the
 *            server never says which: an inviter is not told the other person's answer through this). The suggestion
 *            stays the reader's, for this invitation or a new one, until they set it aside.
 *   READY    the World exists and the reader is its member: the suggestion is offered there as the World's settings
 *            proposal, prefilled, for the reader to review and send - never sent by itself.
 *
 * The truth is the server's (it survives navigation and restart); this holds the last read only. Nothing is ever sent to
 * the other person: the invitation carried the Shared ID alone, and a proposal is the reader's own act inside the World.
 */
import type { PreparedWorld } from '../runtime-entry';

export interface PreparedWorldsPort {
  bindPreparedWorld(sourceTurnId: string, input: { readonly commandId: string; readonly name: string | null; readonly purpose: string | null }): Promise<boolean>;
  preparedWorlds(): Promise<readonly PreparedWorld[] | null>;
  settlePreparedWorld(sourceTurnId: string, outcome: 'USED' | 'DISMISSED'): Promise<boolean>;
}

export interface PreparedWorldsState {
  /** The last read (null: not read, or unreadable - nothing is shown then). */
  readonly items: readonly PreparedWorld[] | null;
}

export interface PreparedWorldsController {
  getState(): PreparedWorldsState;
  subscribe(listener: () => void): () => void;
  /** Read again (the Shared area was entered, an invitation was sent, a World was entered). */
  refresh(): void;
  /** Keep the reader's edited suggestion with the invitation command just SUBMITTED. */
  keep(sourceTurnId: string, commandId: string, suggestion: { readonly name: string | null; readonly purpose: string | null }): Promise<boolean>;
  /** The suggestion became the World's settings proposal (USED), or the reader set it aside (DISMISSED). */
  settle(sourceTurnId: string, outcome: 'USED' | 'DISMISSED'): Promise<boolean>;
  /** The READY suggestion for this World, if any. */
  readyFor(worldId: string): PreparedWorld | null;
}

export function createPreparedWorldsController({ port, isCurrent }: { readonly port: PreparedWorldsPort; readonly isCurrent: () => boolean }): PreparedWorldsController {
  let state: PreparedWorldsState = { items: null };
  const listeners = new Set<() => void>();
  let generation = 0;
  const publish = (next: PreparedWorldsState) => {
    state = next;
    for (const listener of Array.from(listeners)) listener();
  };
  const refresh = () => {
    if (!isCurrent()) return;
    const mine = ++generation;
    void port.preparedWorlds().then((items) => {
      // A later read stands; an unreadable answer keeps what was shown rather than inventing an empty list.
      if (!isCurrent() || mine !== generation || items === null) return;
      publish({ items });
    }, () => undefined);
  };
  const trim = (text: string | null) => (text === null || text.trim() === '' ? null : text.trim());
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    refresh,
    async keep(sourceTurnId, commandId, suggestion) {
      const name = trim(suggestion.name);
      const purpose = trim(suggestion.purpose);
      if (!isCurrent() || (name === null && purpose === null)) return false;
      const kept = await port.bindPreparedWorld(sourceTurnId, { commandId, name, purpose }).catch(() => false);
      if (kept) refresh();
      return kept;
    },
    async settle(sourceTurnId, outcome) {
      if (!isCurrent()) return false;
      const settled = await port.settlePreparedWorld(sourceTurnId, outcome).catch(() => false);
      if (settled && state.items !== null) publish({ items: state.items.filter((item) => item.sourceTurnId !== sourceTurnId) });
      return settled;
    },
    readyFor: (worldId) => state.items?.find((item) => item.worldId !== null && item.worldId.toLowerCase() === worldId.toLowerCase()) ?? null,
  };
}
