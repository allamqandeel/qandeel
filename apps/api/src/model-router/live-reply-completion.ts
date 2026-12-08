// RECOVERY-01 Task 9.1, Directive v1.4 §2 (QAN-BL-VOICE-15) — the live call's dynamic reply completion.
//
// v1.3's fixed 160-token answer bound cut the person's meaning in 8 of 273 real replies and cut four prepared-action lines,
// and the fixed 5 000 ms whole-reply abort could end a reply that was still writing useful words. The Product Owner's v1.4
// decision replaces them with bounds that separate the three things they had mixed up:
//   - the SPEECH budget: the words the person hears may use `speechTokens` answer tokens (320, an evaluable trial value,
//     not a final cap). Counted as the provider's answer-text deltas written BEFORE the intent channel opens; a reply that
//     reaches it is ended exactly like one that reached the provider's own bound (its released sentences stand);
//   - the ACTION-COMPLETION budget: once the words have ended and the intent channel has opened ("one line at the very end
//     of your reply"), the line may use `actionReserveTokens` more, so the end of the speech budget never cuts an action.
//     The provider's output bound is the sum, so the provider itself still bounds the whole;
//   - STALL versus PROGRESS: after the first answer text, a reply is given up only when no new text arrives for
//     `stallTimeoutMs` (a stall), never because it is still writing; the attempt's ceiling (`LIVE_REPLY_CEILING_MS`) is
//     the bounded backstop. 2 000 ms to the first text stays as it was; 2 s / 5 s stay the reliability TARGETS, measured.
// No retry is added and nothing continues past these bounds. Barge-in is unchanged (the caller's signal still aborts).
//
// Evidence (v1.3 Phase A diagnostics, 126 real Luna replies at a 480-token bound, content-free): the answer rate was
// p10 112 / p50 131 / min 92 tokens per second; the "longer answer" requests needed 132 – 388 tokens, two exceeded 480; the
// other turns never needed more than 153. The 27 action lines of v1.3 measured at most 919 characters (about 385 tokens at
// the measured p10 of 2.39 characters per token).
//
// Why 704: the frozen context budget (QIR-004 A3) reserves FAST's output at 1 024 answer tokens (+ the reasoning reserve) and
// the live call assembles on FAST, so the live call's provider bound may not exceed the text reply's own: 320 + 704 = 1 024.
// 704 tokens hold about 1 680 characters at p10 - 1.8 times the longest observed action line. A line longer than that (the
// marker may hold up to MAX_MARKER_CONTENT characters) reaches the provider's bound unfinished, and an unfinished action is
// never executed (rule 5 / VOICE-14: the words before it stand). That case is recorded, not hidden.

export interface LiveReplyCompletion {
  /** Answer tokens for the words the person hears (the provider's text deltas before the intent channel opens). */
  readonly speechTokens: number;
  /** Answer tokens only the intent channel may use after the words end; the provider's output bound is the sum. */
  readonly actionReserveTokens: number;
  /** After the first answer text, this long without new text is a stall; a reply still writing is never cut by time. */
  readonly stallTimeoutMs: number;
}

export const LIVE_REPLY_COMPLETION: LiveReplyCompletion = Object.freeze({ speechTokens: 320, actionReserveTokens: 704, stallTimeoutMs: 1_500 });

/**
 * The attempt's ceiling: a maximal reply (320 speech tokens and a 704-token action line) at the slowest measured rate
 * (92 tokens/s, about 11.1 s) after the 2 s first-text bound ends inside it; a reply that still reaches the ceiling (a slower
 * provider) ends there with its released sentences kept (and its action kept when the message was already whole).
 */
export const LIVE_REPLY_CEILING_MS = 15_000;

/** The provider's answer bound for a live-call reply: the speech budget plus the action-completion reserve. */
export const liveReplyOutputTokens = (completion: LiveReplyCompletion): number => completion.speechTokens + completion.actionReserveTokens;

/**
 * One attempt's progress. `beforeDelta` is asked before each answer-text delta reaches the release guard: 'BOUND' when that
 * delta would exceed the speech budget while the intent channel is still closed (the router then stops reading, and the
 * delta is not used). `progress` re-arms the stall timer on every delta. Keeps nothing after the attempt.
 */
export class LiveReplyProgress {
  private speechDeltas = 0;
  private stall: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly completion: LiveReplyCompletion, private readonly onStall: () => void) {}

  beforeDelta(intentChannelOpened: boolean): 'BOUND' | null {
    if (intentChannelOpened) return null;
    this.speechDeltas += 1;
    return this.speechDeltas > this.completion.speechTokens ? 'BOUND' : null;
  }

  progress(): void {
    if (this.stall !== undefined) clearTimeout(this.stall);
    this.stall = setTimeout(this.onStall, this.completion.stallTimeoutMs);
  }

  /** The speech deltas counted so far (evidence: compared with the provider's reported output tokens). */
  get speechDeltaCount(): number {
    return this.speechDeltas;
  }

  dispose(): void {
    if (this.stall !== undefined) clearTimeout(this.stall);
    this.stall = undefined;
  }
}
