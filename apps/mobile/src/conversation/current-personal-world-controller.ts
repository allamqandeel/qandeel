/**
 * COSMOS E-2 corrections, Slice C (the Product Owner's D-5, Option U, 2026-11-20) — the person's CURRENT Personal World
 * for THIS identity, read through the transport bound to it and HELD only for presentation: the server is the authority
 * and every refresh replaces the whole world. Nothing here writes the T-02 kernel, dispatches a Product action, moves the
 * Session-bound camera or touches the timeline: the current world is a separate mode of the Personal map, beside the
 * Session-bound one. Retired with the generation like everything else bound to it.
 */
import type { CurrentPersonalThread, CurrentPersonalWorld, DisclosedThreadRelation, TopicConversationsCursor } from '@qandeel/runtime';

import type { CurrentPersonalWorldApiClient, TopicConversationsOutcome, TopicKnowledgeOutcome, TopicKnowledgePageRequest } from '../runtime-entry';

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
   * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 E-C: one page of what QANDEEL knows now about one topic, read on the same
   * identity-bound transport. Not held here: the knowledge belongs to the open PEEK that asked for it; a retired
   * generation reads nothing.
   */
  topicKnowledge(threadId: string, request: TopicKnowledgePageRequest): Promise<TopicKnowledgeOutcome>;
  retire(): void;
}

export interface CurrentPersonalWorldControllerOptions {
  readonly transport: Pick<CurrentPersonalWorldApiClient, 'read'> & Partial<Pick<CurrentPersonalWorldApiClient, 'topicConversations' | 'topicKnowledge'>>;
  readonly isCurrent: () => boolean;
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
  const held = (world: CurrentPersonalWorld) => set({ status: 'READY', threads: world.threads, relations: world.relations, asOf: world.asOf });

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
    retire() {
      retired = true;
      listeners.clear();
    },
  };
  return controller;
}
