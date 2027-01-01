/**
 * COSMOS E-2 corrections, Slice C (the Product Owner's D-5, Option U, 2026-11-20) — the person's CURRENT Personal World
 * for THIS identity, read through the transport bound to it and HELD only for presentation: the server is the authority
 * and every refresh replaces the whole world. Nothing here writes the T-02 kernel, dispatches a Product action, moves the
 * Session-bound camera or touches the timeline: the current world is a separate mode of the Personal map, beside the
 * Session-bound one. Retired with the generation like everything else bound to it.
 */
import type { CurrentPersonalThread, CurrentPersonalWorld, DisclosedThreadRelation, TopicConversationsCursor } from '@andeel/runtime';

import type {
  CurrentPersonalWorldApiClient, KnowledgeCorrectionOutcome, TopicConversationsOutcome, TopicCorrectionAct, TopicKnowledgeOutcome, TopicKnowledgePageRequest,
  KnowledgeWordsOutcome, OpenMatter, ReadingWord, TopicPartsOutcome, UnderstandingNotesOutcome,
} from '../runtime-entry';
import { createUnderstandingDeletionCommands, mintDeletionCommandId, type UnderstandingDeletionResult } from './understanding-deletion';

/**
 * ISR-01 Stage 3 (§2.5): what a correction did, as a surface needs it. APPLIED - the topics changed (the world is read
 * again); NOT_NOW - the server answered and nothing changed (said so, never shown as a success); FAILED - not known to have
 * happened (a retry sends the SAME command). STALE (Stage 3 amendment 4) - the topic changed since it was shown
 * (REVISION_BASIS_STALE): nothing changed, and the surface says so in its own words and shows the topic again.
 */
export type TopicCorrectionResult = 'APPLIED' | 'STALE' | 'NOT_NOW' | 'FAILED';

export type CurrentPersonalWorldStatus = 'IDLE' | 'LOADING' | 'READY' | 'UNAVAILABLE';

export interface CurrentPersonalWorldState {
  readonly status: CurrentPersonalWorldStatus;
  /** The world as last served; empty until READY. */
  readonly threads: readonly CurrentPersonalThread[];
  /** MAP-RECOVERY-01 FIX-2 (0211): the current established relations among `threads`, as last served. */
  readonly relations: readonly DisclosedThreadRelation[];
  /** The instant of the last successful read, or null. The present, never a Session Position. */
  readonly asOf: string | null;
}

export interface CurrentPersonalWorldController {
  getState(): CurrentPersonalWorldState;
  subscribe(listener: () => void): () => void;
  /**
   * Read (again). A READY world stays shown until the new one lands. Asked while a read is on its way, it is coalesced
   * (D-MOTION-02): ONE more read follows that one, so what was committed meanwhile is never lost, and reads never
   * overlap, so an older answer never lands after a newer one.
   */
  refresh(): void;
  /** One Thread of the held world, by id, or null. */
  thread(id: string): CurrentPersonalThread | null;
  /**
   * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B: one page of one topic's conversations, read on the same identity-bound transport.
   * Not held here: the list belongs to the open PEEK that asked for it; a retired generation reads nothing.
   */
  topicConversations(threadId: string, after: TopicConversationsCursor | null): Promise<TopicConversationsOutcome>;
  /**
   * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 E-C: one page of what ANDEEL knows now about one topic, read on the same
   * identity-bound transport. Not held here: the knowledge belongs to the open PEEK that asked for it; a retired
   * generation reads nothing.
   */
  topicKnowledge(threadId: string, request: TopicKnowledgePageRequest): Promise<TopicKnowledgeOutcome>;
  /**
   * R3 WP2 (AM-07): the person's own words behind one Reading, and what is not clear yet: read for the open sheet that asks, on
   * the same identity-bound transport, and held nowhere.
   */
  readingWords(sessionId: string, tc: number, readingId: string): Promise<KnowledgeWordsOutcome<ReadingWord>>;
  openMatters(): Promise<KnowledgeWordsOutcome<OpenMatter>>;
  /**
   * ISR-01 S1-D: the person's confirmed deletion of one of their topics. Once the server says it is gone (deleted, already
   * deleted, or not theirs / no longer there) the topic leaves the held world at once and is never shown again in this
   * generation, even from a read that was already on its way; the world is then read again. A failure changes nothing,
   * and a retry sends the SAME command.
   */
  deleteTopic(threadId: string): Promise<UnderstandingDeletionResult>;
  /** ISR-01 S1-D: the same for one Reading; a deleted Reading is never shown again in this generation (`readingDeleted`). */
  deleteReading(readingId: string): Promise<UnderstandingDeletionResult>;
  /** ISR-01 S1-D: this Reading was deleted in this generation: whatever page still carries it, it is not drawn. */
  readingDeleted(readingId: string): boolean;
  /**
   * ISR-01 Stage 3 (§2.5): the quiet notes - and whether the person's corrections exist at all. OFF (the server flag, or not
   * active for this person) and UNAVAILABLE both mean: show no correction act.
   */
  understandingNotes(): Promise<UnderstandingNotesOutcome>;
  /** ISR-01 Stage 3: the person saw a note. */
  seeUnderstandingNote(noteId: string): Promise<boolean>;
  /**
   * ISR-01 Stage 3 (§2.5): the person's confirmed correction of one topic (merge into another, not a topic, reinstate).
   * APPLIED reads the world again; a retry of an unsettled act sends the SAME command.
   */
  correctTopic(threadId: string, act: TopicCorrectionAct): Promise<TopicCorrectionResult>;
  /** Stage 3 amendment 4 (World correction controls): the parts of one topic the person may split off or move. */
  topicParts(threadId: string): Promise<TopicPartsOutcome>;
  /** Stage 3 amendment 4: the person's chosen parts to another of their topics (a MOVE), by command, as `correctTopic`. */
  moveParts(cuIds: readonly string[], toThreadId: string): Promise<TopicCorrectionResult>;
  /** ISR-01 Stage 3: the topics the person said were not topics in this generation, each with its undo (a REINSTATE). */
  removedTopics(): readonly { readonly threadId: string; readonly name: string | null }[];
  retire(): void;
}

export interface CurrentPersonalWorldControllerOptions {
  readonly transport: Pick<CurrentPersonalWorldApiClient, 'read'>
    & Partial<Pick<CurrentPersonalWorldApiClient, 'topicConversations' | 'topicKnowledge' | 'readingWords' | 'openMatters' | 'deleteTopic' | 'deleteReading'
      | 'understandingNotes' | 'seeUnderstandingNote' | 'correctTopic' | 'topicParts' | 'moveUnits'>>;
  readonly isCurrent: () => boolean;
  /** ISR-01 S1-D: the command id of a new confirmed deletion (tests pin it). */
  readonly newCommandId?: () => string;
}

const EMPTY: CurrentPersonalWorldState = Object.freeze({ status: 'IDLE', threads: [], relations: [], asOf: null });

export function createCurrentPersonalWorldController(options: CurrentPersonalWorldControllerOptions): CurrentPersonalWorldController {
  const listeners = new Set<() => void>();
  let state: CurrentPersonalWorldState = EMPTY;
  let retired = false;
  let reading = false;
  let again = false;
  const live = () => !retired && options.isCurrent();
  const set = (next: Partial<CurrentPersonalWorldState>) => {
    if (!live()) return;
    state = Object.freeze({ ...state, ...next });
    for (const listener of Array.from(listeners)) listener();
  };
  // ISR-01 S1-D: what the person deleted in this generation is never held again, whatever a read still carries.
  const deletedThreads = new Set<string>();
  const deletedReadings = new Set<string>();
  const deletions = createUnderstandingDeletionCommands(options.newCommandId);
  // ISR-01 Stage 3: the command of a correction that did not settle, kept for the person's retry of the SAME act.
  const corrections = new Map<string, string>();
  let removed: readonly { readonly threadId: string; readonly name: string | null }[] = [];
  const withoutDeleted = (threads: readonly CurrentPersonalThread[], relations: readonly DisclosedThreadRelation[]) => ({
    threads: threads.filter((thread) => !deletedThreads.has(thread.id)),
    relations: relations.filter((relation) => !deletedThreads.has(relation.a) && !deletedThreads.has(relation.b)),
  });
  const held = (world: CurrentPersonalWorld) => set({ status: 'READY', ...withoutDeleted(world.threads, world.relations), asOf: world.asOf });
  /**
   * One confirmed correction, settled: the SAME command until the server is known to have answered; only APPLIED is a
   * change; a stale topic (amendment 4) is said apart from every other "nothing changed".
   */
  const settleCorrection = async (key: string, send: (commandId: string) => Promise<KnowledgeCorrectionOutcome>): Promise<TopicCorrectionResult | KnowledgeCorrectionOutcome> => {
    const commandId = corrections.get(key) ?? (options.newCommandId ?? mintDeletionCommandId)();
    corrections.set(key, commandId);
    let outcome: KnowledgeCorrectionOutcome;
    try {
      outcome = await send(commandId);
    } catch {
      return 'FAILED';
    }
    if (outcome.kind === 'UNAVAILABLE' || outcome.kind === 'UNAUTHENTICATED') return 'FAILED';
    corrections.delete(key);
    // The topic changed since it was shown: nothing changed, and the world is read again (re-present it).
    if (outcome.kind === 'NOT_NOW' && outcome.outcome === 'STALE') { if (live()) controller.refresh(); return 'STALE'; }
    if (outcome.kind !== 'APPLIED') return outcome.kind === 'NOT_NOW' ? 'NOT_NOW' : 'FAILED';
    return outcome;
  };

  const controller: CurrentPersonalWorldController = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh() {
      if (!live()) return;
      if (reading) { again = true; return; }
      reading = true;
      set({ status: state.status === 'READY' ? 'READY' : 'LOADING' });
      const landed = () => {
        reading = false;
        if (again) { again = false; controller.refresh(); }
      };
      void options.transport.read().then((outcome) => {
        if (live()) {
          if (outcome.kind === 'READ') held(outcome.world);
          else set({ status: 'UNAVAILABLE' });
        }
        landed();
      }, () => {
        set({ status: 'UNAVAILABLE' });
        landed();
      });
    },
    thread: (id) => state.threads.find((thread) => thread.id === id) ?? null,
    async topicConversations(threadId, after) {
      const read = options.transport.topicConversations;
      if (!live() || read === undefined) return { kind: 'UNAVAILABLE', detail: 'no current generation reads it' };
      const outcome = await read.call(options.transport, threadId, after);
      return live() ? outcome : { kind: 'UNAVAILABLE', detail: 'the generation was retired' };
    },
    async topicKnowledge(threadId, request) {
      const read = options.transport.topicKnowledge;
      if (!live() || read === undefined) return { kind: 'UNAVAILABLE', detail: 'no current generation reads it' };
      const outcome = await read.call(options.transport, threadId, request);
      return live() ? outcome : { kind: 'UNAVAILABLE', detail: 'the generation was retired' };
    },
    async readingWords(sessionId, tc, readingId) {
      const read = options.transport.readingWords;
      if (!live() || read === undefined) return { kind: 'UNAVAILABLE', detail: 'no current generation reads it' };
      const outcome = await read.call(options.transport, sessionId, tc, readingId);
      return live() ? outcome : { kind: 'UNAVAILABLE', detail: 'the generation was retired' };
    },
    async openMatters() {
      const read = options.transport.openMatters;
      if (!live() || read === undefined) return { kind: 'UNAVAILABLE', detail: 'no current generation reads it' };
      const outcome = await read.call(options.transport);
      return live() ? outcome : { kind: 'UNAVAILABLE', detail: 'the generation was retired' };
    },
    async deleteTopic(threadId) {
      const send = options.transport.deleteTopic;
      if (!live() || send === undefined) return 'FAILED';
      const result = await deletions.delete('topics', threadId, (_target, id, commandId) => send.call(options.transport, id, commandId));
      if (result !== 'DELETED' || !live()) return result;
      deletedThreads.add(threadId);
      set(withoutDeleted(state.threads, state.relations));
      controller.refresh();
      return result;
    },
    async deleteReading(readingId) {
      const send = options.transport.deleteReading;
      if (!live() || send === undefined) return 'FAILED';
      const result = await deletions.delete('readings', readingId, (_target, id, commandId) => send.call(options.transport, id, commandId));
      if (result === 'DELETED' && live()) deletedReadings.add(readingId);
      return result;
    },
    readingDeleted: (readingId) => deletedReadings.has(readingId),
    removedTopics: () => removed,
    async understandingNotes() {
      const read = options.transport.understandingNotes;
      if (!live() || read === undefined) return { kind: 'OFF' };
      try {
        const outcome = await read.call(options.transport);
        return live() ? outcome : { kind: 'OFF' };
      } catch {
        return { kind: 'UNAVAILABLE', detail: 'the notes read failed' };
      }
    },
    async seeUnderstandingNote(noteId) {
      const send = options.transport.seeUnderstandingNote;
      if (!live() || send === undefined) return false;
      return send.call(options.transport, noteId).catch(() => false);
    },
    async correctTopic(threadId, act) {
      const send = options.transport.correctTopic;
      if (!live() || send === undefined) return 'FAILED';
      const settled = await settleCorrection(`${threadId}:${JSON.stringify(act)}`, (commandId) => send.call(options.transport, threadId, act, commandId));
      if (typeof settled === 'string') return settled;
      if (act.kind === 'NOT_A_TOPIC') {
        const name = state.threads.find((thread) => thread.id === threadId)?.name.text ?? null;
        removed = [...removed.filter((entry) => entry.threadId !== threadId), { threadId, name }];
      } else if (act.kind === 'REINSTATE') {
        removed = removed.filter((entry) => entry.threadId !== threadId);
      }
      if (live()) { set({}); controller.refresh(); }
      return 'APPLIED';
    },
    async topicParts(threadId) {
      const read = options.transport.topicParts;
      if (!live() || read === undefined) return { kind: 'OFF' };
      try {
        const outcome = await read.call(options.transport, threadId);
        return live() ? outcome : { kind: 'OFF' };
      } catch {
        return { kind: 'UNAVAILABLE', detail: 'the parts read failed' };
      }
    },
    async moveParts(cuIds, toThreadId) {
      const send = options.transport.moveUnits;
      if (!live() || send === undefined || cuIds.length === 0) return 'FAILED';
      const subjects = cuIds.map((cuId) => ({ cuId }));
      const settled = await settleCorrection(`move:${toThreadId}:${JSON.stringify(subjects)}`, (commandId) => send.call(options.transport, subjects, toThreadId, commandId));
      if (typeof settled === 'string') return settled;
      if (live()) { set({}); controller.refresh(); }
      return 'APPLIED';
    },
    retire() {
      retired = true;
      listeners.clear();
    },
  };
  return controller;
}
