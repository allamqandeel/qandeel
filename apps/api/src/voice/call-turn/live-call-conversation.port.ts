import type { SpokenUse } from '../../cognition/person-cache-purge';
import { Injectable } from '@nestjs/common';
import type { SpeechHintCandidate, SpeechPerformance } from '../../speech-rendering';

/**
 * S8B-05 CP2 (contract §5, "Voice owns audio; the Orchestrator owns generation") — what the call turn engine asks of the
 * conversation for ONE committed spoken turn: Safety (S1 – S3, stored through `storeSafety` before anything is generated),
 * the call's context (D-05-08), and the REALTIME generation, released piece by piece into `release`.
 *
 * ConversationModule composes VoiceModule, so voice cannot inject the orchestrator. VoiceModule provides this binding;
 * ConversationModule registers its implementation into it at start. Unbound (a process without the conversation), a
 * committed turn is not answered and its exchange is left to the call's own close.
 */
export interface LiveCallReleasedSpeech {
  /** RECOVERY-01 Task 8: the brain's performance for this piece (directions at offsets in it). */
  readonly performance: SpeechPerformance;
  readonly hints: readonly SpeechHintCandidate[];
  /** False once the person took back what the piece may rest on: what is not yet spoken of it is not asked of the voice. */
  readonly use?: SpokenUse;
}

export interface LiveCallReplyRequest {
  readonly userId: string;
  readonly sessionId: string;
  readonly callId: string;
  readonly callTurnIndex: number;
  readonly userTurnId: string;
  /** The committed turn's words (finals only; never a partial), or the message typed during the call. */
  readonly content: string;
  /**
   * S8B-05 CP4 (D-05-07): SPEECH (the default) is answered aloud; TEXT, a message typed during the call, is answered in
   * text: the same Safety, context and REALTIME generation, without the spoken-reply guidance.
   */
  readonly channel?: 'SPEECH' | 'TEXT';
  /** CTKL-01 (D-CTKL-05): the call's validated IANA zone (from its upgrade), or absent: the clock of the grounded context. */
  readonly timeZone?: string;
  /** The words of the spoken turn the recognizer was unsure of (0302), when there are any. */
  readonly heardUnsurely?: readonly string[];
  readonly accessToken: string;
  /** Aborts the generation (a newer turn closed this exchange, the call ended). */
  readonly signal: AbortSignal;
  /** S2: the turn's Safety disposition, stored once before generation. Rejects when it cannot be stored. */
  storeSafety(disposition: 'ALLOW' | 'GUIDED' | 'BLOCK'): Promise<void>;
  /** One released piece of the reply, in order, while the rest is generated. */
  release(piece: string, speech: LiveCallReleasedSpeech): void;
}

/**
 * CTKL-01 (QAN-BL-VOICE-10): why a FAILED generation failed - the brain's own failure kind after its bounded retry
 * (TRANSIENT, PERMANENT, TIMEOUT, INTERRUPTED, REFUSAL, UNKNOWN), or UNAVAILABLE when the reply could not be prepared (no
 * brain bound, the context or the Safety could not be read or stored). A class only; never words.
 */
export type LiveCallReplyFailure = 'TRANSIENT' | 'PERMANENT' | 'TIMEOUT' | 'INTERRUPTED' | 'REFUSAL' | 'UNKNOWN' | 'UNAVAILABLE'
  // ISR-01 AI-01 (0265): the REPLY disclosure in force does not name the provider - refused before any request (not a fault).
  | 'PROVIDER_NOT_COVERED';

/** How the generation ended. `stages` are monotonic milliseconds from the request (latency evidence; no words). */
export interface LiveCallReplyOutcome {
  readonly kind: 'COMPLETE' | 'WITHHELD_TAIL' | 'FAILED';
  /** CTKL-01: present exactly when `kind` is FAILED. */
  readonly failure?: LiveCallReplyFailure;
  readonly stages: Readonly<Record<string, number>>;
  /** The history pairs and the estimated tokens the model received (context-window evidence, D-05-08; no words). */
  readonly context?: {
    readonly windowExchanges: number;
    readonly retrievedExchanges: number;
    /** In-call retrieval (A1 §4): HIT / NONE / NOT_ASKED, or TIMEOUT / FAILED (skipped without error, counted). */
    readonly retrieval?: 'HIT' | 'NONE' | 'NOT_ASKED' | 'TIMEOUT' | 'FAILED';
    /** RECOVERY-01 Task 9.1 v1.4 §4: where the turn's capability truth came from (READ / LAST_KNOWN_GOOD / UNREAD). */
    readonly capabilities?: 'READ' | 'LAST_KNOWN_GOOD' | 'UNREAD';
    readonly estimatedTokens: number;
  };
}

/** S3: what the Safety recovery of one committed turn needs: the turn, its reader's scope and the one store. */
export type LiveCallSafetyRequest = Pick<LiveCallReplyRequest, 'userId' | 'sessionId' | 'callId' | 'callTurnIndex' | 'userTurnId' | 'content' | 'accessToken' | 'storeSafety'>;

export interface LiveCallConversation {
  reply(request: LiveCallReplyRequest): Promise<LiveCallReplyOutcome>;
  /**
   * S3 (the turn's Safety was never stored: the generation failed or stopped before it): recompute it with the SAME gate
   * over the SAME context reader (the closed exchanges before the turn are immutable under N1, so the input is the one
   * the reply had) and store it once. Rejects, storing nothing, when the context cannot be read now; never a default.
   */
  settleSafety(request: LiveCallSafetyRequest): Promise<void>;
}

@Injectable()
export class LiveCallConversationBinding {
  private bound: LiveCallConversation | null = null;

  bind(conversation: LiveCallConversation): void {
    this.bound = conversation;
  }

  get conversation(): LiveCallConversation | null {
    return this.bound;
  }
}
