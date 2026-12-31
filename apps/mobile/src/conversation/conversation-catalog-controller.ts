/**
 * COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20) — the presentation controller of the Personal
 * conversation catalog for ONE runtime generation.
 *
 * It holds the list as the server last answered it and the one in-progress rename, and nothing else: no Session, no
 * credential, no persistence, no second catalog (the list is `GET /conversation/sessions`, owner-scoped on the server;
 * T-13 keeps only the ONE active Session locator per identity). Switching conversations is NOT done here — the
 * integration owner rebuilds the session runtime, because a switch replaces everything bound to a generation — this
 * controller only names which Session is open now, so the list can mark it.
 *
 * Retired with the generation like every other controller: a late answer never reaches a replaced list.
 */
import type { ConversationCatalogApiClient, ConversationCatalogEntry } from '../runtime-entry';
import { createUnderstandingDeletionCommands, type UnderstandingDeletionResult } from './understanding-deletion';

export type ConversationCatalogStatus = 'IDLE' | 'LOADING' | 'READY' | 'UNAVAILABLE';

export interface ConversationCatalogState {
  readonly status: ConversationCatalogStatus;
  /** As the server ordered them: newest activity first. */
  readonly entries: readonly ConversationCatalogEntry[];
  /** R3 WP3: there are older conversations than the ones held, and whether they are being read or could not be. */
  readonly older: 'NONE' | 'MORE' | 'LOADING' | 'UNAVAILABLE';
  /** The Session open in this generation. The list marks it; selecting it is a no-op switch. */
  readonly currentSessionId: string;
  /** The row whose title is being edited, if any. */
  readonly renaming: string | null;
  /** A rename the server refused (bad words) or could not take; cleared by the next edit. */
  readonly renameFailed: boolean;
}

export interface ConversationCatalogController {
  getState(): ConversationCatalogState;
  subscribe(listener: () => void): () => void;
  /** Read the list now (opening the surface, after a switch, after a rename). A read already in flight is not doubled. */
  refresh(): void;
  /** R3 WP3: read the next older page, when there is one and none is being read. */
  loadOlder(): void;
  beginRename(sessionId: string): void;
  cancelRename(): void;
  /** Append the title on the server; on success the row is updated from the server's own answer. */
  rename(sessionId: string, title: string): Promise<boolean>;
  /** COSMOS E-2 Slice A: append the person's alias for one of their Personal topics; the projection is re-read by the caller. */
  renameThread(threadId: string, alias: string): Promise<boolean>;
  /**
   * ISR-01 S1-D: the person's confirmed deletion of one of their conversations - never the one open now (its session runtime
   * is bound to it; the person opens another first). Once the server says it is gone the row leaves the list at once and is
   * never listed again in this generation, even by a read already on its way; the list is then read again. A failure
   * changes nothing, and a retry sends the SAME command.
   */
  deleteConversation(sessionId: string): Promise<UnderstandingDeletionResult>;
  retire(): void;
}

export interface ConversationCatalogControllerOptions {
  readonly transport: Pick<ConversationCatalogApiClient, 'listSessions' | 'renameSession' | 'setThreadAlias'>
    & Partial<Pick<ConversationCatalogApiClient, 'deleteConversation'>>;
  readonly currentSessionId: string;
  readonly isCurrent: () => boolean;
  /** ISR-01 S1-D: the command id of a new confirmed deletion (tests pin it). */
  readonly newCommandId?: () => string;
  /** R3 WP3: the server says it is gone, so whatever this phone kept of it (an unsent draft) goes too. */
  readonly onDeleted?: (sessionId: string) => void;
}

export function createConversationCatalogController(options: ConversationCatalogControllerOptions): ConversationCatalogController {
  const listeners = new Set<() => void>();
  let state: ConversationCatalogState = { status: 'IDLE', entries: [], older: 'NONE', currentSessionId: options.currentSessionId, renaming: null, renameFailed: false };
  let retired = false;
  let reading = false;
  const live = () => !retired && options.isCurrent();
  const set = (next: Partial<ConversationCatalogState>) => {
    if (!live()) return;
    state = { ...state, ...next };
    for (const listener of Array.from(listeners)) listener();
  };
  // ISR-01 S1-D: a conversation the person deleted in this generation is never listed again, whatever a read still carries.
  const deleted = new Set<string>();
  const deletions = createUnderstandingDeletionCommands(options.newCommandId);
  const listed = (entries: readonly ConversationCatalogEntry[]) => entries.filter((entry) => !deleted.has(entry.sessionId));

  const controller: ConversationCatalogController = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh() {
      if (!live() || reading) return;
      reading = true;
      set({ status: state.status === 'READY' ? 'READY' : 'LOADING' });
      void options.transport.listSessions().then((outcome) => {
        reading = false;
        if (!live()) return;
        if (outcome.kind !== 'LISTED') {
          set({ status: 'UNAVAILABLE' });
          return;
        }
        // The older pages already read stay under the newest one: what they hold is older than its last row.
        const last = outcome.entries[outcome.entries.length - 1];
        const held = new Set(outcome.entries.map((entry) => entry.sessionId));
        const below = !outcome.hasOlder || last === undefined ? []
          : state.entries.filter((entry) => !held.has(entry.sessionId) && Date.parse(entry.listedAt) <= Date.parse(last.listedAt));
        set({
          status: 'READY', entries: listed([...outcome.entries, ...below]),
          older: !outcome.hasOlder ? 'NONE' : below.length === 0 ? 'MORE' : state.older,
        });
      }, () => {
        reading = false;
        set({ status: 'UNAVAILABLE' });
      });
    },
    loadOlder() {
      const last = state.entries[state.entries.length - 1];
      if (!live() || reading || state.status !== 'READY' || last === undefined || (state.older !== 'MORE' && state.older !== 'UNAVAILABLE')) return;
      reading = true;
      set({ older: 'LOADING' });
      void options.transport.listSessions(last).then((outcome) => {
        reading = false;
        if (!live()) return;
        if (outcome.kind !== 'LISTED') {
          set({ older: 'UNAVAILABLE' });
          return;
        }
        const held = new Set(state.entries.map((entry) => entry.sessionId));
        set({ entries: listed([...state.entries, ...outcome.entries.filter((entry) => !held.has(entry.sessionId))]), older: outcome.hasOlder ? 'MORE' : 'NONE' });
      }, () => {
        reading = false;
        set({ older: 'UNAVAILABLE' });
      });
    },
    beginRename(sessionId) {
      set({ renaming: sessionId, renameFailed: false });
    },
    cancelRename() {
      set({ renaming: null, renameFailed: false });
    },
    async rename(sessionId, title) {
      if (!live()) return false;
      const outcome = await options.transport.renameSession(sessionId, title);
      if (!live()) return false;
      if (outcome.kind !== 'RENAMED') {
        set({ renameFailed: true });
        return false;
      }
      set({
        renaming: null,
        renameFailed: false,
        entries: state.entries.map((entry) => (entry.sessionId === sessionId ? { ...entry, title: outcome.title } : entry)),
      });
      return true;
    },
    async renameThread(threadId, alias) {
      if (!live()) return false;
      const outcome = await options.transport.setThreadAlias(threadId, alias);
      return live() && outcome.kind === 'ALIASED';
    },
    async deleteConversation(sessionId) {
      const send = options.transport.deleteConversation;
      // ISR-01 Final Corrective Round (DEC-15): the open conversation too, once the person confirmed it; the server ends it
      // (and a call on it) through its own end path before the deletion, and the surface then leaves it for a new one.
      if (!live() || send === undefined) return 'FAILED';
      const result = await deletions.delete('conversations', sessionId, (_target, id, commandId) => send.call(options.transport, id, commandId));
      if (result !== 'DELETED' || !live()) return result;
      deleted.add(sessionId);
      options.onDeleted?.(sessionId);
      set({
        entries: listed(state.entries),
        renaming: state.renaming === sessionId ? null : state.renaming,
        renameFailed: state.renaming === sessionId ? false : state.renameFailed,
      });
      controller.refresh();
      return result;
    },
    retire() {
      retired = true;
      listeners.clear();
    },
  };
  return controller;
}

/** The name a row is shown under: the person's title, else their first words, else nothing (the surface says "untitled"). */
export function conversationDisplayName(entry: Pick<ConversationCatalogEntry, 'title' | 'opening'>): string | null {
  if (entry.title !== null && entry.title.trim() !== '') return entry.title;
  if (entry.opening !== null && entry.opening.trim() !== '') return entry.opening;
  return null;
}
