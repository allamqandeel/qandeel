/**
 * S7-02 — the Personal Replay entry and selection owner for ONE runtime generation and ONE conversation.
 *
 * It holds what the entry, the menu and the selection show, and nothing that is truth elsewhere. It is not a Replay
 * store, not a player and not persistence. It READS the conversation (the W1A-01 controller's exchanges) and never
 * writes it: the composer's words, an unresolved submission, the history and the reply all stay exactly where they
 * are, so cancelling a selection returns to the live conversation unchanged. It touches no Analysis, map, graphic or
 * motion state.
 *
 * ## REPLAY-RECOVERY-01 (the Product Owner's D-01 … D-10, 2026-12-01): one act, straight to watching
 *
 * A Replay is the conversation's own messages, opened by the reader and watched at once. There is no draft to save, no
 * preview to prepare and no private copy to finalize first, and nothing waits for the analysis: the whole conversation,
 * one finished call, or a part of either (one message when both ends are the same) is opened by ONE command,
 * `POST /replay/open`, whose answer is the finalized version to watch. Its three outcomes are the only ones the reader
 * sees: it opened (the player is handed the version), it is not available (said plainly), or it did not work (said
 * plainly, with Try again).
 *
 * ## The entry is a hint; the command is the permission
 *
 *   - `GET /replay/capability` is read as a HINT, with three outcomes (REPLAY-RECOVERY-01, D-06, P6). OPEN draws the
 *     entry. CLOSED (the gate: a genuine authorization condition) takes it away, so the Conversation looks exactly as
 *     it did before S7-02; the Personal Replay gate ships closed. UNREADABLE (a network error, a timeout, a 5xx, a
 *     malformed answer) is never a loss of entitlement: the last valid state is kept (an entry drawn stays drawn and
 *     its menu stays open), and the hint is read again on its own (`REPLAY_HINT_RETRY_MS`), then whenever the
 *     conversation moves on or the menu opens - never an app restart. Previous rule: an unreadable hint hid the entry
 *     like a closed gate, and a hidden entry was never read again (P6, the entry that disappeared mid-session).
 *   - With the hint open, the slot is reserved, and the entry is drawn as soon as the conversation shows a message - its
 *     newest one included, whatever the analysis has reached (D-02 / D-03). A brand-new conversation advertises nothing.
 *   - Every command re-binds the gate on the server. `NOT_AVAILABLE_NOW` is answered as such, and the hint is read again.
 *
 * ## The send rules it enforces
 *
 *   - A part is named by its first and last MESSAGE (their turn ids), never by a position; several parts of the conversation are
 *     one Replay (R3 WP6), and what lies between them is left out. The server reads the
 *     conversation as the reader saw it and opens EXACTLY the messages between the two ends - never extended and never
 *     shortened; a human message chosen alone, or at the end of a part, is opened without ANDEEL's answer to it (the
 *     Product Owner's architectural clarification, 2026-12-01, principle 5: exact user selection). The marks and the
 *     count here show exactly that.
 *   - ONE command id per attempt, minted when the reader opens, and kept with the exact request it names. An answer that
 *     cannot be read is never success and never failure: "Try again" re-issues the SAME command, which the server answers
 *     from its committed history, so a retry can never open a second Replay. A command the server refused because the
 *     conversation moved (CHANGED / SOURCE_CHANGED) or because its id was taken is tried again under a new id.
 *   - The identity is the token's: no user, owner, source class or unit id is ever sent.
 */
import type {
  CommittedEventsResult,
  ConversationExchangeView, ConversationOpeningView,
  ReplayCapabilityResult,
  ReplayCoverageView,
  ReplayOpenResult,
  ReplayOpenTarget,
  ReplayPartEnds,
  TemporalHeadResult,
} from '../runtime-entry';
import { MAX_TEMPORAL_EVENT_PAGE as REPLAY_EVENTS_PAGE } from '../temporal';
import { displayedMessageIds, proveAnchors, type AnchorProof } from './replay-anchors';

/** The transport this owner needs. Production passes the S7-02 `ReplayApiClient`. */
export interface ReplayEntryTransport {
  capability(): Promise<ReplayCapabilityResult>;
  /** REPLAY-RECOVERY-01: the one open act. */
  open(commandId: string, sessionId: string, target: ReplayOpenTarget): Promise<ReplayOpenResult>;
  liveHead(sessionId: string): Promise<TemporalHeadResult>;
  committedEvents(sessionId: string, afterSp?: number): Promise<CommittedEventsResult>;
}

/** The read-only view of the conversation this owner needs (the W1A-01 controller satisfies it). */
export interface ReplayConversationSource {
  getState(): { readonly exchanges: readonly ConversationExchangeView[]; readonly openings?: readonly ConversationOpeningView[] };
  subscribe(listener: () => void): () => void;
}

/**
 * UNKNOWN  — not read yet: nothing is drawn.
 * HIDDEN   — the capability hint is closed or unreadable: no entry and no slot.
 * RESERVED — the hint is open, the conversation shows no message yet: the slot is held, the entry is not drawn.
 * AVAILABLE — the entry is drawn.
 */
export type ReplayEntryStatus = 'UNKNOWN' | 'HIDDEN' | 'RESERVED' | 'AVAILABLE';
/**
 * What an open act names: the whole conversation, one finished call, or a part (one message, or more). PREPARED
 * (RECOVERY-01 Task 9) is a part a reply of ANDEEL's prepared, opened by the reader's own tap: its two ends are the range
 * the server resolved and re-checked, and it is one act of the line (like WHOLE), never a selection.
 */
export type ReplayScope = 'WHOLE' | 'PART' | 'CALL' | 'PREPARED';
/** Where the reader opened it from: the player's way back names it. */
export type ReplayOpenOrigin = 'CONVERSATION' | 'ANALYSIS';

/**
 * The open act's outcomes other than OPENED, as the reader is told them:
 *
 * NOT_AVAILABLE — the gate refused, nothing the reader may replay is there, or an original voice in it can no longer be
 *                 played (never replaced by synthesis or a transcript): said plainly, with no retry;
 * FAILED        — it did not work: refused before admission, the conversation moved while it opened, or its answer
 *                 could not be read. Try again re-issues the same command where the server may hold it, else a new one.
 */
export type ReplaySelectionProblem = 'NOT_AVAILABLE' | 'FAILED';

export interface ReplayCommandAttempt {
  readonly id: string;
  readonly scope: ReplayScope;
  readonly origin: ReplayOpenOrigin;
  readonly target: ReplayOpenTarget;
  /** R3 WP6: where it starts once it opens (`openFrom`); never sent, and kept for Try again. */
  readonly startAt?: number;
  /** OPENING while in flight; FAILED when it did not work (Try again is offered). */
  readonly phase: 'OPENING' | 'FAILED';
  /** FAILED only: whether Try again re-issues THIS command id (the server may hold it) or a new one. */
  readonly retrySame: boolean;
}

/** What is being chosen, as message ids — never list positions — so new messages move nothing. */
export interface ReplaySelectionState {
  readonly scope: 'PART';
  /**
   * The committed-unit proof, read only to word a voice message of several units (RA-13 / RA-16). It never decides
   * what may be opened: a part is opened by its messages, proven or not.
   */
  readonly proof: 'LOADING' | 'UNAVAILABLE' | AnchorProof;
  /** Every message chosen, in no order of its own. */
  readonly chosen: readonly string[];
  /** A part begun and not yet ended: its first tap. The next tap on another message ends the part there. */
  readonly anchor: string | null;
  /** What will open: the chosen messages in the conversation's order, as parts. Null while nothing is chosen. */
  readonly range: ReplayPartView | null;
  readonly problem: ReplaySelectionProblem | null;
  readonly command: ReplayCommandAttempt | null;
}

export interface ReplayPartView {
  /** Each run of chosen messages, by its first and last; one unbroken part is one. */
  readonly parts: readonly ReplayPartEnds[];
  /** The displayed messages it holds: exactly those chosen, never extended and never shortened. */
  readonly messageIds: readonly string[];
  readonly messageCount: number;
}

/** REPLAY-RECOVERY-01: the player's handoff — the finalized version to watch, by identity. Never a screen element. */
export interface ReplayOpenHandoff {
  readonly sessionId: string;
  readonly replayId: string;
  readonly versionId: string;
  readonly coverage: ReplayCoverageView;
  /** The server's count of the messages it holds. */
  readonly momentCount: number;
  readonly origin: ReplayOpenOrigin;
  /** R3 WP6: the Session Position it starts from (a topic's place, or the words a Reading rests on). Absent: its beginning. */
  readonly startAt?: number;
}

// REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01): the S7-03 / S7-04
// draft handoff is RETIRED with the draft flow it carried; a Replay made before is opened by its id alone.

/** The one line for an act of the whole conversation or a call: OPENING (busy, no words), NOT_AVAILABLE, FAILED. */
export type ReplayNotice = 'OPENING' | 'NOT_AVAILABLE' | 'FAILED';

export interface ReplayEntryState {
  readonly status: ReplayEntryStatus;
  /** The ASIDE, while open: the whole conversation, or a part of it. */
  readonly menu: { readonly open: true } | null;
  readonly selection: ReplaySelectionState | null;
  /** The act of the whole conversation or a call, in flight or failed (a part's is its selection's). */
  readonly command: ReplayCommandAttempt | null;
  readonly notice: ReplayNotice | null;
  /** The last Replay opened here, handed to the player. */
  readonly opened: ReplayOpenHandoff | null;
}

export interface ReplayEntryController {
  getState(): ReplayEntryState;
  subscribe(listener: () => void): () => void;
  /** Read the hint once. Idempotent. */
  ensure(): void;
  openMenu(): void;
  closeMenu(): void;
  /** WHOLE opens the whole conversation at once; PART starts choosing a part. */
  choose(choice: 'WHOLE' | 'PART'): void;
  /** The whole conversation, from elsewhere (the Analysis's own entry). */
  openWhole(origin: ReplayOpenOrigin): void;
  /**
   * R3 WP6: the whole conversation, started at the moment of one Session Position - from a topic, or from words a Reading
   * rests on. Nothing is left out: what came before is there to go back to.
   */
  openFrom(origin: ReplayOpenOrigin, startAt: number): void;
  /** One finished call, entire. */
  openCall(callId: string): void;
  /**
   * RECOVERY-01 Task 9: the parts a reply prepared, as the server resolved them, on the reader's tap. The server opens
   * exactly what they hold; they are never opened without the tap.
   */
  openPrepared(parts: readonly ReplayPartEnds[]): void;
  /** RECOVERY-01 Task 9 v1.1: start choosing a part directly (a part a reply named that the server could not find exactly). */
  choosePart(): void;
  /**
   * PART only (R3 WP6). The first tap begins a part with one message and the second ends it there. After that, a message not
   * chosen begins another part, and a chosen one is left out.
   */
  toggle(messageId: string): void;
  /** PART only: open what is chosen (one message, or more). */
  confirm(): void;
  /** Try again after FAILED: the same command where the server may hold it, else a new one. */
  retry(): void;
  /** Leave the selection. An act in flight is kept, and its answer still lands. */
  cancel(): void;
  dismissNotice(): void;
  retire(): void;
}

export interface ReplayEntryControllerOptions {
  readonly sessionId: string;
  readonly transport: ReplayEntryTransport;
  readonly conversation: ReplayConversationSource;
  readonly isCurrent: () => boolean;
  /** Mints a command id. Injectable so a test can name ids; production uses the default. */
  readonly newCommandId?: () => string;
  /** The player's opening: called once for each Replay opened here. */
  readonly onOpened?: (handoff: ReplayOpenHandoff) => void;
  /** The timer an unreadable hint is read again by. Injectable so a test can step it; production uses setTimeout. */
  readonly setTimer?: (callback: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
}

/**
 * D-06 (P6): after an unreadable hint, it is read again after each of these waits in turn while it stays unreadable
 * (about two minutes in all); after that, the next time the conversation moves on or the menu opens. Bounded: one
 * timer at a time, and none once the hint has been read.
 */
export const REPLAY_HINT_RETRY_MS: readonly number[] = Object.freeze([2_000, 5_000, 15_000, 30_000, 60_000]);

/** At most this many event pages are read for one proof (256 events each). Beyond it the proof is not attempted. */
export const MAX_PROOF_PAGES = 64;

/** A UUID v4 command id. An idempotency key, not a secret; it carries no reader data. */
export function mintReplayCommandId(): string {
  const bytes = new Uint8Array(16);
  const source = (globalThis as { crypto?: { getRandomValues?: (b: Uint8Array) => Uint8Array } }).crypto;
  if (typeof source?.getRandomValues === 'function') source.getRandomValues(bytes);
  else for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const lower = (id: string) => id.toLowerCase();

/** The displayed messages from one to the other, both included, whichever comes first. */
function between(displayed: readonly string[], one: string, other: string): readonly string[] {
  const a = displayed.indexOf(one);
  const b = displayed.indexOf(other);
  return a < 0 || b < 0 ? [] : displayed.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/**
 * What the chosen messages make, as the server will open it: EXACTLY them, in the conversation's order, each unbroken run a
 * part - never extended to ANDEEL's answer and never shortened (REPLAY-RECOVERY-01; the Product Owner's architectural
 * clarification, 2026-12-01, principle 5). Pure.
 */
export function partsOf(exchanges: readonly ConversationExchangeView[], chosen: readonly string[], openings: readonly ConversationOpeningView[] = []): ReplayPartView | null {
  const wanted = new Set(chosen.map(lower));
  const messageIds: string[] = [];
  const parts: { firstTurnId: string; lastTurnId: string }[] = [];
  let open = false;
  for (const id of displayedMessageIds(exchanges, openings)) {
    const inside = wanted.has(id);
    if (inside) {
      messageIds.push(id);
      if (open) parts[parts.length - 1]!.lastTurnId = id;
      else parts.push({ firstTurnId: id, lastTurnId: id });
    }
    open = inside;
  }
  if (messageIds.length === 0) return null;
  return Object.freeze({ parts: Object.freeze(parts.map((part) => Object.freeze(part))), messageIds: Object.freeze(messageIds), messageCount: messageIds.length });
}

type ReplayEventPage = Extract<CommittedEventsResult, { kind: 'READ' }>['events'];

export function createReplayEntryController(options: ReplayEntryControllerOptions): ReplayEntryController {
  const { sessionId, transport, conversation, isCurrent } = options;
  const newId = options.newCommandId ?? mintReplayCommandId;

  let state: ReplayEntryState = Object.freeze({ status: 'UNKNOWN', menu: null, selection: null, command: null, notice: null, opened: null });
  const listeners = new Set<() => void>();
  let retired = false;
  let ensured = false;
  let hintOpen = false;
  /** D-06 (P6): the hint's last answer could not be read; the timed re-reads made in this streak; the one timer. */
  let hintUnreadable = false;
  let hintRetries = 0;
  let hintTimer: unknown = null;
  const setTimer = options.setTimer ?? ((callback: () => void, ms: number): unknown => setTimeout(callback, ms));
  const clearTimer = options.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  /** Bumped whenever a selection is entered or left, so a late proof never lands in another selection. */
  let selectionGeneration = 0;

  const live = () => !retired && isCurrent();
  const exchanges = () => conversation.getState().exchanges;
  const openings = () => conversation.getState().openings ?? [];
  /** The newest message displayed. The conversation moves on when it changes; an older page loading does not move it. */
  const newestMessage = (): string | null => displayedMessageIds(exchanges(), openings()).at(-1) ?? null;
  let seenNewest = newestMessage();

  function update(patch: Partial<ReplayEntryState>): void {
    state = Object.freeze({ ...state, ...patch });
    for (const listener of Array.from(listeners)) listener();
  }

  /** Re-derive what will open from what is chosen and what is displayed now. Never moves a choice. */
  function resolved(selection: Omit<ReplaySelectionState, 'range'> & { readonly range?: ReplayPartView | null }): ReplaySelectionState {
    const range = partsOf(exchanges(), selection.chosen, openings());
    return Object.freeze({ ...selection, range });
  }

  function setSelection(selection: ReplaySelectionState | null): void {
    update({ selection });
  }

  // ------------------------------------------------------------------------------------------------ the hint
  /** The entry is drawn once the conversation shows a message; nothing about its analysis is waited for. */
  function availability(): ReplayEntryStatus {
    return exchanges().length + openings().length > 0 ? 'AVAILABLE' : 'RESERVED';
  }

  function cancelHintRetry(): void {
    if (hintTimer === null) return;
    clearTimer(hintTimer);
    hintTimer = null;
  }

  function onHint(hint: ReplayCapabilityResult): void {
    if (!live()) return;
    if (hint.kind !== 'READ') {
      // Unreadable is not a closed gate (D-06): nothing drawn is taken away, and the hint is asked again on its own.
      hintUnreadable = true;
      const wait = REPLAY_HINT_RETRY_MS[hintRetries];
      if (hintTimer === null && wait !== undefined) {
        hintRetries += 1;
        hintTimer = setTimer(() => {
          hintTimer = null;
          if (live()) void readHint();
        }, wait);
      }
      return;
    }
    hintUnreadable = false;
    hintRetries = 0;
    cancelHintRetry();
    hintOpen = hint.creationAvailable;
    if (!hintOpen) {
      update({ status: 'HIDDEN', menu: null });
      return;
    }
    if (state.status !== availability()) update({ status: availability() });
  }

  function readHint(): Promise<void> {
    return transport.capability().then(onHint, () => onHint({ kind: 'UNAVAILABLE' }));
  }

  const unsubscribe = conversation.subscribe(() => {
    if (!live()) return;
    if (hintOpen && state.status !== availability()) update({ status: availability() });
    // The unavailable line belongs to the moment it answered; the conversation moving on - any new message, sent or
    // answered - takes it away. An older page loading is not the conversation moving on.
    const newest = newestMessage();
    const movedOn = newest !== seenNewest;
    seenNewest = newest;
    if (movedOn && state.notice === 'NOT_AVAILABLE') update({ notice: null });
    // D-06: a hint that could not be read is asked again when the conversation moves on (no timer is waiting).
    if (movedOn && hintUnreadable && hintTimer === null) void readHint();
    const selection = state.selection;
    if (selection !== null) setSelection(resolved(selection));
  });

  // ------------------------------------------------- the words of a voice message of several units (RA-13 / RA-16)
  async function readEvents(): Promise<ReplayEventPage[] | null> {
    const pages: ReplayEventPage[] = [];
    let cursor: number | undefined;
    for (let page = 0; page < MAX_PROOF_PAGES; page += 1) {
      const read = await transport.committedEvents(sessionId, cursor);
      if (read.kind !== 'READ') return null;
      pages.push(read.events);
      if (read.events.length < REPLAY_EVENTS_PAGE) return pages;
      cursor = read.events[read.events.length - 1]!.lastSp;
    }
    return null;
  }

  function startProof(generation: number): void {
    void (async () => {
      const pages = await readEvents();
      const head = pages === null ? null : await transport.liveHead(sessionId);
      const proven = pages === null || head === null || head.kind !== 'READ' ? null : proveAnchors(sessionId, pages.flat(), head.liveHead);
      const selection = state.selection;
      if (!live() || selection === null || generation !== selectionGeneration) return;
      setSelection(Object.freeze({ ...selection, proof: proven !== null && proven.ok ? proven.proof : 'UNAVAILABLE' }));
    })();
  }

  function enterPart(): void {
    selectionGeneration += 1;
    setSelection(resolved({ scope: 'PART', proof: 'LOADING', chosen: [], anchor: null, problem: null, command: null }));
    update({ menu: null, notice: null, command: null });
    startProof(selectionGeneration);
  }

  // ---------------------------------------------------------------------------------------------- the act
  function issue(attempt: ReplayCommandAttempt): void {
    const sending = Object.freeze({ ...attempt, phase: 'OPENING' as const });
    if (sending.scope === 'PART') {
      const selection = state.selection;
      if (selection !== null) setSelection(Object.freeze({ ...selection, command: sending, problem: null }));
    } else {
      update({ command: sending, notice: 'OPENING', menu: null });
    }
    void transport.open(sending.id, sessionId, sending.target).then(
      (result) => settle(sending, result),
      () => settle(sending, { kind: 'OUTCOME_UNKNOWN' }),
    );
  }

  /** The act this answer belongs to is still the one shown (a part's in its selection, the others' in the line). */
  function current(attempt: ReplayCommandAttempt): boolean {
    return attempt.scope === 'PART' ? state.selection?.command?.id === attempt.id : state.command?.id === attempt.id;
  }

  function failed(attempt: ReplayCommandAttempt, problem: ReplaySelectionProblem, retrySame: boolean): void {
    const kept = problem === 'FAILED' ? Object.freeze({ ...attempt, phase: 'FAILED' as const, retrySame }) : null;
    if (attempt.scope === 'PART') {
      const selection = state.selection;
      if (selection !== null) setSelection(resolved({ ...selection, command: kept, problem }));
      return;
    }
    update({ command: kept, notice: problem });
  }

  function settle(attempt: ReplayCommandAttempt, result: ReplayOpenResult): void {
    if (!live() || !current(attempt)) return;
    switch (result.kind) {
      case 'OPENED': {
        const opened: ReplayOpenHandoff = Object.freeze({
          sessionId, replayId: result.answer.replayId, versionId: result.answer.versionId, coverage: result.answer.coverage,
          momentCount: result.answer.momentCount, origin: attempt.origin, ...(attempt.startAt === undefined ? {} : { startAt: attempt.startAt }),
        });
        if (attempt.scope === 'PART') selectionGeneration += 1;
        update({ opened, command: null, notice: null, ...(attempt.scope === 'PART' ? { selection: null } : {}) });
        options.onOpened?.(opened);
        return;
      }
      case 'REFUSED_BY_SERVER':
        if (result.refusal === 'NOT_AVAILABLE_NOW') {
          failed(attempt, 'NOT_AVAILABLE', false);
          void readHint();
        } else if (result.refusal === 'UNAVAILABLE' || result.refusal === 'RECORDING_UNAVAILABLE') {
          failed(attempt, 'NOT_AVAILABLE', false);
        } else {
          // CHANGED / SOURCE_CHANGED: the conversation moved while it opened; COMMAND_CONFLICT: the id was taken. Nothing
          // was opened: Try again opens anew.
          failed(attempt, 'FAILED', false);
        }
        return;
      case 'NOT_ADMITTED':
        // Refused before anything was written: the same command may be sent again.
        failed(attempt, 'FAILED', true);
        return;
      case 'OUTCOME_UNKNOWN':
        // It may have opened: only the same command can tell, and the server answers it from its own history.
        failed(attempt, 'FAILED', true);
        return;
    }
  }

  function openNew(scope: ReplayScope, origin: ReplayOpenOrigin, target: ReplayOpenTarget, startAt?: number): void {
    issue({ id: newId(), scope, origin, target, ...(startAt === undefined ? {} : { startAt }), phase: 'OPENING', retrySame: false });
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    ensure() {
      if (!live() || ensured) return;
      ensured = true;
      void readHint();
    },
    openMenu() {
      if (!live() || state.status !== 'AVAILABLE' || state.selection !== null || state.command?.phase === 'OPENING') return;
      update({ menu: { open: true }, notice: null, command: null });
      // The hint is read again on every opening; a closed gate takes the entry away.
      void readHint();
    },
    closeMenu() {
      if (!live() || state.menu === null) return;
      update({ menu: null });
    },
    choose(choice) {
      if (!live() || state.menu === null) return;
      if (choice === 'PART') {
        enterPart();
        return;
      }
      update({ menu: null });
      openNew('WHOLE', 'CONVERSATION', { kind: 'WHOLE' });
    },
    openWhole(origin) {
      if (!live() || state.status !== 'AVAILABLE' || state.command?.phase === 'OPENING') return;
      selectionGeneration += 1;
      update({ menu: null, selection: null });
      openNew('WHOLE', origin, { kind: 'WHOLE' });
    },
    openFrom(origin, startAt) {
      // The act itself is where the server decides; the gate is not waited for (a conversation just opened has not read it yet).
      if (!live() || state.command?.phase === 'OPENING') return;
      selectionGeneration += 1;
      update({ menu: null, selection: null });
      openNew('WHOLE', origin, { kind: 'WHOLE' }, startAt);
    },
    openCall(callId) {
      if (!live() || !hintOpen || state.command?.phase === 'OPENING') return;
      selectionGeneration += 1;
      update({ menu: null, selection: null });
      openNew('CALL', 'CONVERSATION', { kind: 'CALL', callId: lower(callId) });
    },
    openPrepared(parts) {
      // The capability was re-read by the server when the reader opened the prepared action; the open act checks it again.
      if (!live() || state.command?.phase === 'OPENING') return;
      selectionGeneration += 1;
      update({ menu: null, selection: null });
      openNew('PREPARED', 'CONVERSATION', { kind: 'PART', parts: parts.map((part) => ({ firstTurnId: lower(part.firstTurnId), lastTurnId: lower(part.lastTurnId) })) });
    },
    choosePart() {
      if (!live() || state.status !== 'AVAILABLE' || state.selection !== null || state.command?.phase === 'OPENING') return;
      enterPart();
    },
    toggle(messageId) {
      const selection = state.selection;
      if (!live() || selection === null || selection.command?.phase === 'OPENING') return;
      const id = lower(messageId);
      const displayed = displayedMessageIds(exchanges(), openings());
      if (!displayed.includes(id)) return;
      const { chosen, anchor } = selection;
      const next = anchor !== null && displayed.includes(anchor) ? { chosen: [...new Set([...chosen, ...between(displayed, anchor, id)])], anchor: null }
        : chosen.includes(id) ? { chosen: chosen.filter((other) => other !== id), anchor: null }
          : { chosen: [...chosen, id], anchor: id };
      setSelection(resolved({ ...selection, ...next, problem: null, command: null }));
    },
    confirm() {
      const selection = state.selection;
      if (!live() || selection === null || selection.command?.phase === 'OPENING' || selection.range === null) return;
      // The reader's own choice: the server opens exactly it.
      openNew('PART', 'CONVERSATION', { kind: 'PART', parts: selection.range.parts });
    },
    retry() {
      if (!live()) return;
      const attempt = state.selection?.command ?? state.command;
      if (attempt === null || attempt === undefined || attempt.phase !== 'FAILED') return;
      if (attempt.retrySame) issue(attempt);
      else openNew(attempt.scope, attempt.origin, attempt.target, attempt.startAt);
    },
    cancel() {
      const selection = state.selection;
      if (!live() || selection === null || selection.command?.phase === 'OPENING') return;
      selectionGeneration += 1;
      update({ selection: null });
    },
    dismissNotice() {
      if (!live() || state.notice === null || state.notice === 'OPENING') return;
      update({ notice: null, command: null });
    },
    retire() {
      if (retired) return;
      retired = true;
      cancelHintRetry();
      unsubscribe();
      listeners.clear();
    },
  };
}
