/**
 * W1A-01 — the Conversation presentation owner for ONE runtime generation and ONE Session.
 *
 * It holds what the Conversation surface shows and nothing that is Product truth elsewhere: the
 * conversation-so-far as the server last reported it, the composer's text, and the logical
 * submissions not resolved yet (one issued, the rest waiting their turn). It is not a canonical store, not a second semantic world and
 * not persistence. The Analysis world learns about a new reply only through the existing live
 * catch-up seam (`onReplyCommitted`), never through this object.
 *
 * ## The send rules it enforces (Product Owner, W1A-01 §3)
 *
 *   - ONE request in flight at a time, in the order the reader sent (Task 11 Corrective Round 01: the composer is
 *     never locked). A Send while another submission is unresolved joins the OUTBOX behind it, under its own key,
 *     and is issued only when everything before it was answered - the server admits one turn at a time and builds
 *     a reply from completed exchanges only, so this is what keeps order and context. The outbox is bounded
 *     (`MAX_PENDING_SUBMISSIONS`); past it Send does nothing and the words stay in the composer.
 *   - The composer is the reader's at all times: typing is never dropped, and Send empties it at once. The sent
 *     words are held as PROVISIONAL (the issued submission and the outbox) until the server CONFIRMS the committed
 *     turn. They are never a committed utterance before that, because the utterance role means committed human words.
 *   - An unconfirmed submission PAUSES the outbox behind it: nothing later is issued until it resolves.
 *   - ONE idempotency key per logical submission, minted when the reader presses Send and never
 *     reused for different words. "Try again" after an unconfirmed outcome re-issues the SAME words
 *     under the SAME key, which the server resolves to the same turn, so it cannot duplicate.
 *   - A committed turn whose reply FAILED stays in the conversation with its failure and has NO
 *     retry here: the frozen turn-state machine makes FAILED terminal and forbids a replacement
 *     turn, so reply retry is outside W1A-01.
 *   - A definitive refusal before admission (a 4xx, or a request that could not be issued at all)
 *     commits nothing: the words go back to the reader, editable, with the approved "not sent" line.
 *     It implies no retry: a later Send is a NEW submission under a NEW key. The outbox STOPS with it: what waited
 *     behind the refused words is never sent later out of its context, so it goes back to the composer too - the
 *     refused words, then the waiting ones, then whatever the reader was typing, in order, a line each.
 *   - No automatic repetition of a submission. An ambiguous outcome is first RESOLVED BY READING
 *     the history (which admits nothing): a turn found under this submission's key is the answer.
 *
 * ## The only requests this owner sends on its own
 *
 * Both are same-key replays of a turn the server ALREADY admitted, so neither can admit a turn:
 *
 *   - a turn reading has shown COMPLETED re-enters post-finalization establishment (the server's
 *     explicitly supported, idempotent recovery), which cannot generate anything;
 *   - a committed turn still PENDING — typically one restored after a crash — is re-checked through
 *     the SAME canonical path, but only once its generation lease can have expired. For a GENERATING
 *     turn that path is the server's bounded liveness check: a live lease is left alone (still
 *     PENDING), an expired one becomes canonical FAILED, and neither reaches a provider. A turn that
 *     never got as far as its claim is claimed there once, atomically, so it is generated at most
 *     once however many requests race for it. After each re-check the history is read again, and a
 *     turn is re-checked at most `ABANDONED_REPLY_RECHECKS` times, so a turn the server still reports
 *     as PENDING afterwards stays truthfully PENDING instead of being polled.
 *
 * Besides those, it only READS (a read admits nothing): S8B-07 CP1-B A0 → A1, while a finished call's recording is
 * reported PREPARING, the newest page is read again every `PREPARING_RECHECK_MS`, at most `PREPARING_RECHECKS` times in
 * a row, so the record becomes playable once the writer (or recovery) has sealed it. Nothing else re-reads after a call.
 */
import type {
  ConversationAnalysisState,
  ConversationExchangeView,
  ConversationFinishedCallView,
  ConversationOpeningView,
  ConversationHistoryOutcome,
  ConversationStopOutcome,
  ConversationSubmitOutcome,
  ConversationTurnSubmission,
} from '../runtime-entry';
import { mergeOpenings } from './openings';

/** The transport this owner needs. Production passes the T-12P `ConversationTurnApiClient`. */
export interface ConversationTransport {
  submitTurn(sessionId: string, submission: ConversationTurnSubmission): Promise<ConversationSubmitOutcome>;
  readHistory(sessionId: string, options?: { readonly before?: string }): Promise<ConversationHistoryOutcome>;
  /** R3 WP3: stop the reply to the message sent under this key. */
  stopReply(sessionId: string, idempotencyKey: string): Promise<ConversationStopOutcome>;
}

/**
 * The phase of the one ISSUED logical submission.
 *
 *   AWAITING    — issued; the server has not answered yet. The waiting line is shown.
 *   UNCONFIRMED — no answer could confirm whether the words were admitted. The words stay provisional,
 *                 the approved unconfirmed line is shown, "Try again" re-issues the SAME submission, and
 *                 nothing behind it is issued meanwhile.
 */
export type SubmissionPhase = 'AWAITING' | 'UNCONFIRMED';

export interface PendingSubmission {
  readonly content: string;
  readonly key: string;
  readonly phase: SubmissionPhase;
}

/** A submission waiting its turn in the outbox: its words and its own key, minted when Send was pressed. */
export interface QueuedSubmission {
  readonly content: string;
  readonly key: string;
}

/** R3 WP3: the words in the composer, and the messages sent and not confirmed (oldest first), each under its own key. */
export interface UnfinishedWriting {
  readonly draft: string;
  readonly unsent: readonly QueuedSubmission[];
}

/** Where the first read of the conversation-so-far stands. */
export type HistoryStatus = 'LOADING' | 'READY' | 'UNAVAILABLE';

export interface ConversationPresentationState {
  readonly history: HistoryStatus;
  /** The conversation-so-far, oldest to newest, one entry per committed user turn. */
  readonly exchanges: readonly ConversationExchangeView[];
  /**
   * S8B-06 CP3 R3: the finished calls the read pages carried (the server's durable record, J7), oldest to newest by their
   * end. Not turns: the Conversation draws each one at its place in the thread.
   */
  readonly calls: readonly ConversationFinishedCallView[];
  /** ISR-01 Stage 6B: the messages ANDEEL began by itself, oldest to newest. Each stands at its own time in the thread. */
  readonly openings: readonly ConversationOpeningView[];
  readonly hasOlder: boolean;
  readonly loadingOlder: boolean;
  /** The composer's text: the reader's own at all times, never a submission's words. */
  readonly draft: string;
  /** The ONE issued submission (in flight, or unconfirmed), or null. */
  readonly submission: PendingSubmission | null;
  /** What was sent after it and waits its turn, oldest first. Each is issued only once all before it were answered. */
  readonly outbox: readonly QueuedSubmission[];
  /**
   * The last submission was definitively refused before admission and its words (with any that waited behind it)
   * are back in the composer. Cleared by the next Send, or when the reader empties the composer.
   */
  readonly refused: boolean;
  /** R3 WP3: the message whose reply is being stopped, or could not be, by its key. */
  readonly stop: { readonly key: string; readonly phase: 'STOPPING' | 'FAILED' } | null;
}

/**
 * R3 WP3 (`QAN-BL-CONV-01`): the message whose written reply the reader may stop now, by its key: the one in flight, else the
 * newest answered by no one yet. Never a spoken message: its reply is heard, and is stopped where it plays.
 */
export function stoppableReply(state: Pick<ConversationPresentationState, 'submission' | 'exchanges'>): string | null {
  const newest = state.exchanges[state.exchanges.length - 1];
  const shown = state.submission === null ? newest : state.exchanges.find((exchange) => exchange.userTurn.idempotencyKey === state.submission!.key);
  if (shown === undefined) return state.submission?.phase === 'AWAITING' ? state.submission.key : null;
  return shown.replyState === 'PENDING' && shown.voiceNote === undefined ? shown.userTurn.idempotencyKey : null;
}

/** R3 WP3: a written reply the person stopped: the exchange is closed and its reply has no words (a call reply says how it was heard). */
export function replyStopped(exchange: ConversationExchangeView): boolean {
  return exchange.reply !== null && exchange.reply.content === '' && exchange.deliveryState === undefined && exchange.voiceNote === undefined;
}

export interface ConversationController {
  getState(): ConversationPresentationState;
  subscribe(listener: () => void): () => void;
  /** Read the conversation-so-far once. Idempotent; a later call only refreshes the newest page. */
  ensureHistory(): void;
  /** Re-read the history after it failed to load (the approved "Try again" of that state). */
  retryHistory(): void;
  /** Read the next older page, when there is one and none is in flight. */
  loadOlder(): void;
  setDraft(text: string): void;
  /** Send the composer's words as ONE new logical submission: issued now, or queued behind the unresolved ones. */
  send(): void;
  /** Re-issue the unconfirmed submission, same words and same key. Refused in any other phase. */
  retrySubmission(): void;
  /** R3 WP3: stop the written reply `stoppableReply` names. The message stays; no reply to it arrives afterwards. */
  stopReply(): void;
  /**
   * S8B-03 (CP2) — an exchange of THIS Session the server committed through another of its routes, answered whole: it
   * is merged exactly like any server report (the newer report of the same turn wins), a PENDING reply is re-checked by
   * the same-key path above, and a completed reply asks the Analysis owners to catch up. It never sends anything, and
   * an exchange of another Session is ignored.
   */
  adopt(exchange: ConversationExchangeView, sessionOfExchange: string): void;
  /**
   * R3 WP3 (contract v2 §5.1): find out what became of the messages this conversation was given back unconfirmed. It only
   * reads; a message the server does not have stays unconfirmed, for the reader to send again under the same key.
   */
  resumeUnfinished(): void;
  /** Retire with the runtime generation. Every later outcome is dropped. */
  retire(): void;
}

export interface ConversationControllerOptions {
  readonly sessionId: string;
  readonly transport: ConversationTransport;
  /** The runtime generation's own liveness check. An answer arriving after retirement changes nothing. */
  readonly isCurrent: () => boolean;
  /**
   * A reply was committed: ask the Analysis owners to catch up now. Never a second store writer. CTKL-01 T6-B5: when the
   * server stated that the exchange's analysis is still PENDING (durably queued; the reply itself is final), the call says
   * so - the catch-up will not find that exchange's analysis yet, and nothing is to be sent again for it.
   */
  readonly onReplyCommitted: (reply?: { readonly analysisPending: true }) => void;
  /** R3 WP3: what the reader had written here and not finished, as this phone kept it. */
  readonly unfinished?: UnfinishedWriting;
  /** R3 WP3: called whenever what is written and not finished changes, so the phone can keep it. */
  readonly onUnfinishedChanged?: (work: UnfinishedWriting) => void;
  /** Mints a submission key. Injectable so a test can name keys; production uses the default. */
  readonly newSubmissionKey?: () => string;
  readonly setTimer?: (callback: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
}

/** The largest submission the server admits (`validateTurnInput`). The composer never exceeds it. */
export const MAX_SUBMISSION_LENGTH = 20000;

/**
 * The most submissions that may be unresolved at once: the issued one and the outbox behind it. Past it Send does
 * nothing (the words stay in the composer), so a reader far ahead of the replies cannot pile up requests.
 */
export const MAX_PENDING_SUBMISSIONS = 5;

/**
 * How long a submission is waited for before it is treated as unconfirmed.
 *
 * This is the frozen server generation lease (migration 0039, 120 seconds): past it, the server
 * itself stops treating the generation as live. The platform HTTP stacks set no response timeout
 * of their own, so without this a dropped connection would keep the submission waiting indefinitely.
 * A late answer that arrives afterwards is still authoritative and is still applied.
 */
export const SUBMISSION_CONFIRMATION_WINDOW_MS = 120_000;

/** Task 11: while a submission's request is in flight, the history is read this often, this many times at most. */
export const EARLY_REPLY_READ_MS = 2_000;
export const EARLY_REPLY_READS = 20;

/** R3 WP3: a stop pressed before the message reached the server is asked again this often, this many times at most. */
export const STOP_RETRY_MS = 400;
export const STOP_RETRIES = 10;

/**
 * How long a committed PENDING turn is left alone before it is re-checked: the same frozen 120 s
 * generation lease (migration 0039, fixed from the claim and never renewed), plus a margin for
 * clock and transit. A lease that was live when the turn was seen has expired by then.
 */
export const ABANDONED_REPLY_RECHECK_MS = SUBMISSION_CONFIRMATION_WINDOW_MS + 5_000;

/**
 * How many times one PENDING turn is re-checked. The first re-check runs the server's recovery
 * over a lease that has expired; the second covers a first re-check whose own answer was lost.
 */
export const ABANDONED_REPLY_RECHECKS = 2;

/**
 * S8B-07 CP1-B (A0 → A1): how often a finished call whose recording is still PREPARING is read again, and how many times
 * in a row. The writer seals at the call's end; recovery seals a lost writer's recording 60 s after its lease
 * (VOICE_RECOVERY_GRACE_SECONDS), so 36 × 5 s covers both. Past that the record stays truthfully PREPARING until the
 * next read.
 */
export const PREPARING_RECHECK_MS = 5_000;
export const PREPARING_RECHECKS = 36;

/**
 * A submission key: unique per logical submission within the Session, never a credential and never
 * a Session identity. It carries no reader data, so it is safe in presentation state.
 */
export function mintSubmissionKey(): string {
  const random = () => Math.floor(Math.random() * 0x100000000).toString(36).padStart(7, '0');
  return `w1a-${Date.now().toString(36)}-${random()}${random()}${random()}`;
}

const compareExchanges = (a: ConversationExchangeView, b: ConversationExchangeView): number => {
  if (a.userTurn.createdAt !== b.userTurn.createdAt) return a.userTurn.createdAt < b.userTurn.createdAt ? -1 : 1;
  if (a.userTurn.id === b.userTurn.id) return 0;
  return a.userTurn.id < b.userTurn.id ? -1 : 1;
};

/** S8B-06 CP3 R3: merge the finished calls a page carried into the held ones (one per call), oldest to newest by their end. */
function mergeCalls(held: readonly ConversationFinishedCallView[], incoming: readonly ConversationFinishedCallView[] | undefined): readonly ConversationFinishedCallView[] {
  if (incoming === undefined || incoming.length === 0) return held;
  const byId = new Map<string, ConversationFinishedCallView>();
  for (const call of [...held, ...incoming]) byId.set(call.callId, call);
  return [...byId.values()].sort((a, b) => Date.parse(a.endedAt) - Date.parse(b.endedAt) || (a.callId < b.callId ? -1 : a.callId > b.callId ? 1 : 0));
}

/** Merge server-reported exchanges into the held ones. The newer report of the same turn wins. */
function mergeExchanges(held: readonly ConversationExchangeView[], incoming: readonly ConversationExchangeView[]): ConversationExchangeView[] {
  const byId = new Map<string, ConversationExchangeView>();
  for (const exchange of held) byId.set(exchange.userTurn.id, exchange);
  // S8B-03: a submission's answer carries less than a history read (never a turn's origin mark), so what is already
  // held for a turn is kept underneath what arrives.
  for (const exchange of incoming) byId.set(exchange.userTurn.id, { ...byId.get(exchange.userTurn.id), ...exchange });
  return [...byId.values()].sort(compareExchanges);
}

export function createConversationController(options: ConversationControllerOptions): ConversationController {
  const { sessionId, transport, isCurrent, onReplyCommitted } = options;
  const newKey = options.newSubmissionKey ?? mintSubmissionKey;
  const setTimer = options.setTimer ?? ((callback: () => void, ms: number) => setTimeout(callback, ms));
  const clearTimer = options.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));

  const [returned, ...behind] = options.unfinished?.unsent ?? [];
  let state: ConversationPresentationState = Object.freeze({
    history: 'LOADING',
    exchanges: Object.freeze([]),
    calls: Object.freeze([]),
    openings: Object.freeze([]),
    hasOlder: false,
    loadingOlder: false,
    draft: options.unfinished?.draft ?? '',
    submission: returned === undefined ? null : { content: returned.content, key: returned.key, phase: 'AWAITING' as const },
    outbox: Object.freeze(behind),
    refused: false,
    stop: null,
  });
  const listeners = new Set<() => void>();
  let retired = false;
  let historyRequested = false;
  let newestRead: Promise<void> | null = null;
  /**
   * CTKL-01 (QAN-BL-VOICE-10): a refresh asked for while a read is in flight (a call's REPLY_END, its turn) may concern a
   * state the in-flight read began before - so ONE more read follows it, never a doubled one in parallel.
   */
  let newestAgain = false;
  let confirmationTimer: unknown = null;
  let earlyReadTimer: unknown = null;
  /** Committed PENDING turns under re-check, by user-turn id. An entry is never removed, so its count holds. */
  const rechecks = new Map<string, { count: number; timer: unknown; inFlight: boolean }>();
  /** A0 → A1: the one pending re-read while a call record is PREPARING, and how many ran in a row. */
  let preparingTimer: unknown = null;
  let preparingReads = 0;

  const live = () => !retired && isCurrent();

  /** A0 → A1: read the newest page again while a shown call record is PREPARING (bounded); a read admits nothing. */
  function watchPreparing(): void {
    if (!live() || preparingTimer !== null) return;
    if (!state.calls.some((call) => call.recordingStatus === 'PREPARING')) {
      preparingReads = 0;
      return;
    }
    if (preparingReads >= PREPARING_RECHECKS) return;
    preparingReads += 1;
    preparingTimer = setTimer(() => {
      preparingTimer = null;
      if (live()) void readNewest();
    }, PREPARING_RECHECK_MS);
  }

  function update(patch: Partial<ConversationPresentationState>): void {
    state = Object.freeze({ ...state, ...patch });
    if (patch.exchanges !== undefined) watchPending();
    if (patch.calls !== undefined) watchPreparing();
    if (patch.draft !== undefined || patch.submission !== undefined || patch.outbox !== undefined) {
      const { draft, submission, outbox } = state;
      options.onUnfinishedChanged?.({
        draft, unsent: [...(submission === null ? [] : [{ content: submission.content, key: submission.key }]), ...outbox],
      });
    }
    for (const listener of Array.from(listeners)) listener();
  }

  /**
   * Arm a re-check for every committed turn the server reports PENDING, and disarm it for every turn
   * that has since resolved. Nothing is sent here: a re-check fires only after the lease window.
   */
  function watchPending(): void {
    if (!live()) return;
    for (const exchange of state.exchanges) {
      const entry = rechecks.get(exchange.userTurn.id);
      if (exchange.replyState !== 'PENDING') {
        if (entry !== undefined && entry.timer !== null) {
          clearTimer(entry.timer);
          entry.timer = null;
        }
        continue;
      }
      // Without its key a turn has no same-key path to the server's recovery, so it is left as reported.
      if (exchange.userTurn.idempotencyKey === null) continue;
      if (entry !== undefined && (entry.timer !== null || entry.inFlight || entry.count >= ABANDONED_REPLY_RECHECKS)) continue;
      const armed = entry ?? { count: 0, timer: null, inFlight: false };
      rechecks.set(exchange.userTurn.id, armed);
      armed.timer = setTimer(() => recheck(exchange.userTurn.id), ABANDONED_REPLY_RECHECK_MS);
    }
  }

  /** Re-check one PENDING turn through the canonical same-key path, then read the history again. */
  function recheck(turnId: string): void {
    const entry = rechecks.get(turnId);
    if (entry === undefined) return;
    entry.timer = null;
    const exchange = state.exchanges.find((candidate) => candidate.userTurn.id === turnId);
    const key = exchange?.userTurn.idempotencyKey ?? null;
    if (!live() || exchange === undefined || exchange.replyState !== 'PENDING' || key === null) return;
    if (state.submission !== null && state.submission.key === key) {
      // The reader's own request for this turn is still outstanding: it is the one that answers.
      entry.timer = setTimer(() => recheck(turnId), ABANDONED_REPLY_RECHECK_MS);
      return;
    }
    entry.count += 1;
    entry.inFlight = true;
    void transport.submitTurn(sessionId, { content: exchange.userTurn.content, idempotencyKey: key }).then(async (outcome) => {
      if (!live()) return;
      if (outcome.kind === 'ANSWERED') update({ exchanges: mergeExchanges(state.exchanges, [outcome.exchange]) });
      // Whatever this answer was, the authoritative history decides what is shown.
      await readNewest();
      entry.inFlight = false;
      if (!live()) return;
      const now = state.exchanges.find((candidate) => candidate.userTurn.id === turnId);
      if (now?.replyState === 'COMPLETED') onReplyCommitted();
      watchPending();
    });
  }

  /** R3 WP3: ask the server to stop the reply to `key`; its answer is the exchange as it then stands, whatever that is. */
  function stop(key: string, retries: number): void {
    void transport.stopReply(sessionId, key).then((outcome) => {
      if (!live() || state.stop?.key !== key) return;
      if (outcome.kind === 'NOT_ADMITTED' && retries < STOP_RETRIES && owns(key)) {
        setTimer(() => { if (live() && state.stop?.key === key) stop(key, retries + 1); }, STOP_RETRY_MS);
        return;
      }
      if (outcome.kind !== 'ANSWERED') {
        update({ stop: { key, phase: 'FAILED' } });
        return;
      }
      const { exchange } = outcome;
      if (exchange.replyState !== 'PENDING' && owns(key)) commit(key, exchange);
      else {
        update({ exchanges: mergeExchanges(state.exchanges, [exchange]) });
        if (exchange.replyState === 'COMPLETED') onReplyCommitted();
      }
      // Still being written: a Safety reply is given whole.
      update({ stop: null });
    });
  }

  function stopConfirmationWindow(): void {
    if (confirmationTimer !== null) clearTimer(confirmationTimer);
    confirmationTimer = null;
    if (earlyReadTimer !== null) clearTimer(earlyReadTimer);
    earlyReadTimer = null;
  }

  /**
   * RECOVERY-01 Task 11: the request that carries a submission answers only after the exchange is fully established,
   * which can be long after ANDEEL's reply exists. So while it is in flight the history is READ (a pure read: it admits
   * nothing and asks no provider anything) and the exchange under this submission's key is shown as soon as the server
   * has it - the reader's words as committed, then the reply. The submission itself is untouched: it still ends only on
   * its own request's answer, and nothing queued is issued earlier. Bounded: EARLY_REPLY_READS reads at most.
   */
  function watchEarlyReply(key: string, reads: number): void {
    if (reads >= EARLY_REPLY_READS) return;
    earlyReadTimer = setTimer(() => {
      earlyReadTimer = null;
      if (!live() || !owns(key) || state.submission?.phase !== 'AWAITING') return;
      void transport.readHistory(sessionId).then((read) => {
        if (!live() || !owns(key) || state.submission?.phase !== 'AWAITING') return;
        if (read.kind === 'PAGE') {
          const found = read.page.exchanges.find((exchange) => exchange.userTurn.idempotencyKey === key);
          if (found !== undefined) {
            update({ exchanges: mergeExchanges(state.exchanges, read.page.exchanges), calls: mergeCalls(state.calls, read.page.calls), openings: mergeOpenings(state.openings, read.page.openings) });
            if (found.replyState !== 'PENDING') return;
          }
        }
        if (earlyReadTimer === null) watchEarlyReply(key, reads + 1);
      });
    }, EARLY_REPLY_READ_MS);
  }

  /**
   * R3 WP3: the reply to a message the reader came back to is still being written, and no request of this app carries it:
   * the history is read until it is there, as often and as long as for a message being sent.
   */
  function watchReturnedReply(key: string, reads: number): void {
    if (reads >= EARLY_REPLY_READS) return;
    earlyReadTimer = setTimer(() => {
      earlyReadTimer = null;
      if (!live() || state.submission !== null) return;
      void readNewest().then(() => {
        const now = state.exchanges.find((exchange) => exchange.userTurn.idempotencyKey === key);
        if (now?.replyState === 'COMPLETED') onReplyCommitted();
        else if (live() && now?.replyState === 'PENDING' && earlyReadTimer === null) watchReturnedReply(key, reads + 1);
      });
    }, EARLY_REPLY_READ_MS);
  }

  /** Is `key` still the ISSUED submission? Every late answer is checked against this (an outbox item has no answer yet). */
  const owns = (key: string) => state.submission !== null && state.submission.key === key;

  /**
   * The server confirmed the committed turn: it becomes history, and the next of the outbox is issued. T6-B5: an answer whose analysis
   * is PENDING is a complete answer too - the reply is shown, nothing is re-sent, and the catch-up is told it is pending.
   * R3 (review B5): ABANDONED is complete and final as well - nothing is pending, so the catch-up is told nothing more.
   */
  function commit(key: string, exchange: ConversationExchangeView, analysis?: ConversationAnalysisState): void {
    if (!owns(key)) return;
    stopConfirmationWindow();
    update({ exchanges: mergeExchanges(state.exchanges, [exchange]), submission: null, ...(state.stop?.key === key ? { stop: null } : {}) });
    if (exchange.replyState === 'COMPLETED') {
      if (analysis === 'PENDING') onReplyCommitted({ analysisPending: true });
      else onReplyCommitted();
    }
    // Strictly in order: the next words go only now that everything before them is answered.
    const [next, ...rest] = state.outbox;
    if (next === undefined || !live() || state.submission !== null) return;
    update({ outbox: Object.freeze(rest) });
    dispatch(next.content, next.key);
  }

  /**
   * The explicitly supported recovery of already-COMPLETED work: re-enter post-finalization
   * establishment with the same key. Fire-and-forget; its answer can only confirm what is shown.
   */
  function reenterEstablishment(content: string, key: string): void {
    void transport.submitTurn(sessionId, { content, idempotencyKey: key }).then((outcome) => {
      if (!live()) return;
      if (outcome.kind === 'ANSWERED') {
        update({ exchanges: mergeExchanges(state.exchanges, [outcome.exchange]) });
        if (outcome.exchange.replyState === 'COMPLETED') onReplyCommitted();
      }
    });
  }

  /** Resolve an ambiguous outcome by READING. Admits nothing; repeats nothing. */
  async function reconcile(content: string, key: string): Promise<void> {
    const read = await transport.readHistory(sessionId);
    if (!live() || !owns(key)) return;
    if (read.kind === 'PAGE') {
      const found = read.page.exchanges.find((exchange) => exchange.userTurn.idempotencyKey === key);
      if (found !== undefined) {
        update({ exchanges: mergeExchanges(state.exchanges, read.page.exchanges), calls: mergeCalls(state.calls, read.page.calls), openings: mergeOpenings(state.openings, read.page.openings) });
        commit(key, found);
        if (found.replyState === 'COMPLETED') reenterEstablishment(content, key);
        return;
      }
    }
    stopConfirmationWindow();
    update({ submission: { content, key, phase: 'UNCONFIRMED' } });
  }

  function apply(content: string, key: string, outcome: ConversationSubmitOutcome): void {
    if (!live() || !owns(key)) return;
    switch (outcome.kind) {
      case 'ANSWERED':
        commit(key, outcome.exchange, outcome.analysis);
        return;
      case 'REFUSED':
      case 'NOT_ISSUED':
        // Refused before admission: nothing was committed. The words go back to the reader, editable,
        // with the approved "not sent" line, and the submission is over. Its key dies with it. The outbox
        // stops here: what waited behind it is never sent out of its context, and no word is lost - the
        // refused words, the waiting ones and what the reader is typing now, in that order, a line each.
        stopConfirmationWindow();
        update({
          submission: null,
          outbox: Object.freeze([]),
          draft: [content, ...state.outbox.map((queued) => queued.content), state.draft].filter((words) => words.trim().length > 0).join('\n'),
          refused: true,
        });
        return;
      case 'OUTCOME_UNKNOWN':
        void reconcile(content, key);
        return;
    }
  }

  /**
   * Hand one logical submission to the serial sender: sent now when nothing else is unresolved (or when it IS the
   * unresolved one, tried again), queued behind it otherwise. Its key stays its own for its whole life.
   */
  function issue(content: string, key: string): void {
    if (state.submission !== null && state.submission.key !== key) {
      update({ outbox: Object.freeze([...state.outbox, Object.freeze({ content, key })]) });
      return;
    }
    dispatch(content, key);
  }

  /** The ONE request in flight: `content` under `key`, with its own confirmation window. */
  function dispatch(content: string, key: string): void {
    update({ submission: { content, key, phase: 'AWAITING' } });
    stopConfirmationWindow();
    confirmationTimer = setTimer(() => {
      confirmationTimer = null;
      if (!live() || !owns(key) || state.submission?.phase !== 'AWAITING') return;
      void reconcile(content, key);
    }, SUBMISSION_CONFIRMATION_WINDOW_MS);
    watchEarlyReply(key, 0);
    void transport.submitTurn(sessionId, { content, idempotencyKey: key }).then((outcome) => apply(content, key, outcome));
  }

  /** Read the newest page. A read already in flight is shared, never doubled; `fresh` asks for one more read after it. */
  function readNewest(fresh = false): Promise<void> {
    if (newestRead !== null) {
      if (fresh) newestAgain = true;
      return newestRead;
    }
    newestRead = transport.readHistory(sessionId).then((read) => {
      newestRead = null;
      if (!live()) return;
      if (read.kind === 'PAGE') {
        const first = state.history !== 'READY';
        update({
          history: 'READY',
          exchanges: mergeExchanges(state.exchanges, read.page.exchanges),
          calls: mergeCalls(state.calls, read.page.calls),
          openings: mergeOpenings(state.openings, read.page.openings),
          // Only the first page decides whether older turns exist; a refresh never hides them.
          hasOlder: first ? read.page.hasOlder : state.hasOlder,
        });
      } else if (state.history !== 'READY') {
        update({ history: 'UNAVAILABLE' });
      }
      // A read that could not answer still counts: a PREPARING record is asked about again, within the bound.
      watchPreparing();
      if (newestAgain) {
        newestAgain = false;
        if (live()) void readNewest();
      }
    });
    return newestRead;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    ensureHistory() {
      if (!live()) return;
      historyRequested = true;
      void readNewest(state.history === 'READY');
    },
    retryHistory() {
      if (!live() || !historyRequested || state.history !== 'UNAVAILABLE') return;
      update({ history: 'LOADING' });
      void readNewest();
    },
    loadOlder() {
      if (!live() || !state.hasOlder || state.loadingOlder || state.exchanges.length === 0) return;
      const before = state.exchanges[0].userTurn.id;
      update({ loadingOlder: true });
      void transport.readHistory(sessionId, { before }).then((read) => {
        if (!live()) return;
        if (read.kind === 'PAGE') {
          update({
            loadingOlder: false, hasOlder: read.page.hasOlder, exchanges: mergeExchanges(state.exchanges, read.page.exchanges),
            calls: mergeCalls(state.calls, read.page.calls),
            openings: mergeOpenings(state.openings, read.page.openings),
          });
        } else {
          // Nothing to say: the held conversation is still true, and scrolling up asks again.
          update({ loadingOlder: false });
        }
      });
    },
    setDraft(text) {
      if (!live()) return;
      const draft = text.length > MAX_SUBMISSION_LENGTH ? text.slice(0, MAX_SUBMISSION_LENGTH) : text;
      // An emptied composer holds no refused words any more, so the "not sent" line goes with them.
      update(draft.length === 0 ? { draft, refused: false } : { draft });
    },
    send() {
      if (!live()) return;
      const content = state.draft;
      if (content.trim().length === 0 || content.length > MAX_SUBMISSION_LENGTH) return;
      if ((state.submission === null ? 0 : 1) + state.outbox.length >= MAX_PENDING_SUBMISSIONS) return;
      // The composer is the reader's again at once; the words are provisional from here.
      update({ draft: '', refused: false });
      issue(content, newKey());
    },
    retrySubmission() {
      if (!live() || state.submission === null || state.submission.phase !== 'UNCONFIRMED') return;
      const { content, key } = state.submission;
      issue(content, key);
    },
    stopReply() {
      const key = live() ? stoppableReply(state) : null;
      if (key === null || state.stop?.phase === 'STOPPING') return;
      update({ stop: { key, phase: 'STOPPING' } });
      stop(key, 0);
    },
    adopt(exchange, sessionOfExchange) {
      if (!live() || sessionOfExchange !== sessionId) return;
      update({ exchanges: mergeExchanges(state.exchanges, [exchange]) });
      if (exchange.replyState === 'COMPLETED') onReplyCommitted();
    },
    resumeUnfinished() {
      if (!live() || returned === undefined || !owns(returned.key)) return;
      void reconcile(returned.content, returned.key).then(() => {
        const found = state.exchanges.find((exchange) => exchange.userTurn.idempotencyKey === returned.key);
        if (live() && state.submission === null && found?.replyState === 'PENDING') watchReturnedReply(returned.key, 0);
      });
    },
    retire() {
      if (retired) return;
      retired = true;
      // The outbox goes with the generation: nothing of it is ever issued.
      state = Object.freeze({ ...state, outbox: Object.freeze([]) });
      stopConfirmationWindow();
      for (const entry of rechecks.values()) {
        if (entry.timer !== null) clearTimer(entry.timer);
        entry.timer = null;
      }
      if (preparingTimer !== null) clearTimer(preparingTimer);
      preparingTimer = null;
      listeners.clear();
    },
  };
}
