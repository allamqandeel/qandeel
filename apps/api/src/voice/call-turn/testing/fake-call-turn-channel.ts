import type { LiveCallTurnChannel, ReplyAudioPacket } from '../../call/live-call-speech.port';
import type { ServerMessage } from '../../call/live-call.protocol';

/**
 * S8B-05 CP2 — the connection's side of a call turn engine, in memory, for tests only: what was sent to the phone, what
 * went to the ANDEEL track (silence gaps and packets at their clock instants, contiguity enforced as the writer does).
 */
export class FakeCallTurnChannel implements LiveCallTurnChannel {
  readonly sent: ServerMessage[] = [];
  readonly replyAudio: ReplyAudioPacket[] = [];
  readonly andeel: Array<{ kind: 'SILENCE'; endMs: number } | { kind: 'PACKET'; clockMs: number }> = [];
  captureMs = 0;
  userEndMs: number | null = 0;
  token = 'token-a';
  /** CTKL-01 (D-CTKL-05): the upgrade's validated zone, when a test gives one. */
  timeZone?: string;
  /** RECOVERY-01 Task 11: the protocol version the connection negotiated, when a test gives one. */
  protocolVersion?: number;
  private andeelEnd = 0;
  /** Task 10: a v4 phone (REPLY_RESUME) when true; the resumes sent, in order. */
  reversible = false;
  readonly resumes: Array<{ callTurnIndex: number; fromChunkSeq: number; audioBefore: number }> = [];

  constructor(
    readonly userId = '00000000-0000-4000-8000-0000000000a1',
    readonly callId = '00000000-0000-4000-8000-0000000000c1',
    readonly sessionId = '00000000-0000-4000-8000-0000000000b1',
    readonly epoch = 1,
  ) {}

  accessToken(): string {
    return this.token;
  }

  latestCaptureMs(): number {
    return this.captureMs;
  }

  async settleUserTrack(): Promise<number | null> {
    return this.userEndMs;
  }

  andeelEndMs(): number {
    return this.andeelEnd;
  }

  andeelSilence(endMs: number): void {
    if (endMs < this.andeelEnd) throw new Error('CALL_TRACK_NOT_CONTIGUOUS');
    if (endMs > this.andeelEnd) this.andeel.push({ kind: 'SILENCE', endMs });
    this.andeelEnd = endMs;
  }

  andeelAppend(_packet: Buffer, clockMs: number): void {
    if (clockMs !== this.andeelEnd) throw new Error('CALL_TRACK_NOT_CONTIGUOUS');
    this.andeel.push({ kind: 'PACKET', clockMs });
    this.andeelEnd = clockMs + 20;
  }

  async settleAndeelTrack(): Promise<number | null> {
    return this.andeelEnd;
  }

  send(message: ServerMessage): void {
    this.sent.push(message);
  }

  canResumeReply(): boolean {
    return this.reversible;
  }

  resumeReply(callTurnIndex: number, fromChunkSeq: number): boolean {
    if (!this.reversible) return false;
    this.resumes.push({ callTurnIndex, fromChunkSeq, audioBefore: this.replyAudio.length });
    return true;
  }

  sendReplyAudio(packet: ReplyAudioPacket): void {
    this.replyAudio.push(packet);
  }

  /** ISR-01 DEC-02: how many times the engine said the person is speaking (recognised words, partial or final). */
  activity = 0;

  conversationActivity(): void {
    this.activity += 1;
  }

  /** ISR-01 G2 Closure §5: how many times the engine said its recognizer could not be recovered (the call is to end). */
  lost = 0;

  recognitionLost(): void {
    this.lost += 1;
  }

  of<T extends ServerMessage['type']>(type: T): Array<Extract<ServerMessage, { type: T }>> {
    return this.sent.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  }
}
