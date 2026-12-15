import type { RealtimeRecognition } from '../../live-note/live-voice-note.service';
import type {
  AsrConfidenceBand, FinalizableRecognitionSession, SpeechRecognitionUsage, StreamingRecognitionEvent,
} from '../../speech-recognition.adapter';
import type { RecognizedWord } from '../../batch-transcription-jobs.port';

/**
 * One scripted FINAL. S8B-05 CP4: `startMs` / `endMs` place it on the recognizer's stream (0 when not given), and a list
 * answers one finalize() with several FINALs in order (a word of residual echo and the person's words, say).
 */
export interface FakeCallFinal {
  readonly text: string;
  readonly band?: AsrConfidenceBand;
  readonly startMs?: number;
  readonly endMs?: number;
  /** ISR-01 WP1.4: the FINAL's words, as the Speechmatics adapter carries them (absent: a recognizer that reports none). */
  readonly words?: readonly RecognizedWord[];
}
export type FakeCallLine = FakeCallFinal | readonly FakeCallFinal[];
/**
 * The lines a session answers: a list read in order by each session, or (INTEL-LIVE-01 CP2, the device proof) a source asked
 * at every finalize() for the line to answer now, shared by every session of the recognizer.
 */
export type FakeCallScript = readonly FakeCallLine[] | (() => FakeCallLine | undefined);

/**
 * VOICE-RECOVERY (QAN-BL-VOICE-11): the device proofs' numbered synthetic line source, shared by every recognition session
 * of the proof's process (a reconnect or a new call goes on counting). It has no end. The proof servers' 400-line array did:
 * every finalize() after line 400 was ANSWERED with no FINAL words, which the engine rightly takes as nothing recognized, so
 * no turn committed again until the process restarted (LIVE-KNOWLEDGE-MOTION-01 HONOR P6, misread as a barge-in stall).
 */
export function numberedCallLines(options: { readonly from?: number; readonly prefix?: string } = {}): () => FakeCallFinal {
  const prefix = options.prefix ?? 'جملة اختبارية رقم';
  let next = options.from ?? 1;
  return () => ({ text: `${prefix} ${next++}` });
}

/** An INTERIM the fake emits while audio arrives: a test proves it never leaves the engine. */
export const FAKE_CALL_INTERIM = 'INTERIM-NEVER-COMMITTED';

/**
 * S8B-05 CP2 — a scripted realtime recognizer, for tests and the synthetic proof only (never composed by a module). Each
 * `finalize()` (ForceEndOfUtterance) answers with the next scripted FINAL after `finalDelayMs`; audio sent in between
 * produces INTERIMs only. No network code. Its usage is ABSENT unless `reportUsage`, so the gateway's measured bytes
 * settle the ledger row.
 */
export class FakeCallRecognizer implements RealtimeRecognition {
  readonly sessions: FakeCallRecognitionSession[] = [];
  /** ISR-01 G2 Closure §5: every openStream asked, in order (a refused or hung one included). */
  opens = 0;
  /** ISR-01 G2 Closure §5: the next this-many openStream calls are refused (the provider cannot be reached). */
  refuseOpens = 0;
  /** ISR-01 G2 Closure §5: the next this-many openStream calls never answer (a socket that hangs). */
  hangOpens = 0;
  /** ISR-01 G2 Closure §5: a session aborted by the engine keeps its stream open (late results and failures still arrive). */
  lingering = false;

  constructor(private readonly script: FakeCallScript, private readonly options: { finalDelayMs?: number; openDelayMs?: number; neverAnswer?: boolean; interims?: 'ALWAYS' | 'NEVER' } = {}) {}

  async openStream(request: { readonly language: 'ar_en'; readonly signal: AbortSignal }): Promise<FinalizableRecognitionSession> {
    this.opens += 1;
    if (this.refuseOpens > 0) {
      this.refuseOpens -= 1;
      throw new Error('FAKE_RECOGNIZER_REFUSED');
    }
    if (this.hangOpens > 0) {
      this.hangOpens -= 1;
      return new Promise<FinalizableRecognitionSession>(() => undefined);
    }
    if (this.options.openDelayMs) await new Promise((resolve) => setTimeout(resolve, this.options.openDelayMs));
    const session = new FakeCallRecognitionSession(this.script, this.options, request.signal, this.lingering);
    this.sessions.push(session);
    return session;
  }
}

export class FakeCallRecognitionSession implements FinalizableRecognitionSession {
  bytes = 0;
  /** Task 11 (final call reliability): the audio sent that carried sound (silence gives a recognizer no words). */
  soundBytes = 0;
  /** Task 11: whether sound sent now gives words (INTERIMs); a test turns it off for a sound that is not speech. */
  hearsWords: boolean;
  finalizes = 0;
  ended = false;
  /** ISR-01 G2 Closure §5: the engine aborted this session (it closed and disposed it). */
  aborted = false;
  private readonly queue: StreamingRecognitionEvent[] = [];
  private wake: (() => void) | null = null;
  private done = false;
  private next = 0;
  /** ISR-01 G2 Closure §5: the session failed: its result stream throws, every send and finalize is refused. */
  private failure: Error | null = null;
  /** ISR-01 G2 Closure §5: only sends are refused (the socket's write side broke first). */
  private sendsRefused = false;

  constructor(
    private readonly script: FakeCallScript,
    private readonly options: { finalDelayMs?: number; neverAnswer?: boolean; interims?: 'ALWAYS' | 'NEVER' },
    signal: AbortSignal,
    /** ISR-01 G2 Closure §5: an abort does not end the result stream (a provider whose late messages still arrive). */
    public lingering = false,
  ) {
    this.hearsWords = options.interims !== 'NEVER';
    signal.addEventListener('abort', () => this.abort(), { once: true });
  }

  /**
   * ISR-01 G2 Closure §5: the session fails NOW, mid-stream, as a provider session does (a reset, a provider error): its
   * result stream throws, and every later send and finalize is refused. Concurrent with a send in flight, the engine sees
   * two failure events of the same session at once.
   */
  fail(): void {
    this.failure ??= new Error('FAKE_RECOGNIZER_FAILED');
    this.wake?.();
  }

  /** ISR-01 G2 Closure §5: only the next sends are refused; the result stream stays open. */
  refuseSends(): void {
    this.sendsRefused = true;
  }

  /**
   * Task 11 (final call reliability, reply #12): a FINAL the recognizer gives on its own end of utterance, with no
   * ForceEndOfUtterance asked (a real recognizer does; the scripted lines answer finalize() only).
   */
  hear(final: FakeCallFinal): void {
    this.emit({ kind: 'FINAL', speech: { text: final.text, band: final.band ?? 'HIGH', startMs: final.startMs ?? 0, endMs: final.endMs ?? 0, ...(final.words ? { words: final.words } : {}) } });
  }

  private emit(event: StreamingRecognitionEvent): void {
    this.queue.push(event);
    this.wake?.();
  }

  async send(chunk: Buffer): Promise<void> {
    if (this.failure || this.sendsRefused) throw this.failure ?? new Error('FAKE_RECOGNIZER_SEND_REFUSED');
    if (this.done) throw new Error('SESSION_ENDED');
    this.bytes += chunk.length;
    // Task 11 (final call reliability): words come only from sound, as with a real recognizer: digital silence gives none
    // (it gave an INTERIM every 200 ms before, which no recognizer does, and which hid a held reply waiting for words).
    if (!chunk.some((byte) => byte !== 0)) return;
    this.soundBytes += chunk.length;
    // Task 11: NEVER = a recognizer that hears no words in the sound (noise), so it gives no INTERIM either.
    if (this.hearsWords && this.soundBytes % (640 * 10) === 0) this.emit({ kind: 'INTERIM', speech: { text: FAKE_CALL_INTERIM, band: 'LOW', startMs: 0, endMs: 0 } });
  }

  readonly events: AsyncIterable<StreamingRecognitionEvent> = {
    [Symbol.asyncIterator]: () => ({
      next: async (): Promise<IteratorResult<StreamingRecognitionEvent>> => {
        for (;;) {
          const event = this.queue.shift();
          if (event) return { value: event, done: false };
          if (this.failure) throw this.failure;
          if (this.done) return { value: undefined, done: true };
          await new Promise<void>((resolve) => { this.wake = resolve; });
          this.wake = null;
        }
      },
    }),
  };

  async finalize(): Promise<'ANSWERED' | 'TIMED_OUT'> {
    if (this.failure) throw this.failure;
    this.finalizes += 1;
    if (this.options.neverAnswer) {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      return 'TIMED_OUT';
    }
    await new Promise((resolve) => setTimeout(resolve, this.options.finalDelayMs ?? 0));
    const line = typeof this.script === 'function' ? this.script() : this.script[this.next];
    this.next += 1;
    const finals: readonly FakeCallFinal[] = line === undefined ? [] : Array.isArray(line) ? line : [line as FakeCallFinal];
    for (const f of finals) this.emit({ kind: 'FINAL', speech: { text: f.text, band: f.band ?? 'HIGH', startMs: f.startMs ?? 0, endMs: f.endMs ?? 0, ...(f.words ? { words: f.words } : {}) } });
    return 'ANSWERED';
  }

  async end(): Promise<{ readonly operation: 'SPEECHMATICS_REALTIME_TRANSCRIPTION'; readonly usage: SpeechRecognitionUsage }> {
    this.ended = true;
    this.done = true;
    this.wake?.();
    return { operation: 'SPEECHMATICS_REALTIME_TRANSCRIPTION', usage: { completeness: 'ABSENT' } };
  }

  abort(): void {
    this.aborted = true;
    if (this.lingering) return;
    this.done = true;
    this.wake?.();
  }
}
