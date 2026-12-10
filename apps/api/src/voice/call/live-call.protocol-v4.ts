/**
 * RECOVERY-01 Task 10 (QRE-02, reversible interruption) — Live Call protocol v4: v3 plus REPLY_RESUME (the Product Owner's
 * "Silent Reply Reliability — Final PO Correction Authorization", 2026-12-10). The human-readable statement is
 * `docs/voice/QANDEEL_LIVE_CALL_PROTOCOL_v4.md`. v1, v2 and v3 are frozen and unchanged: a phone that does not offer v4 is
 * answered exactly as before, is never sent a v4 message, and its barge-in stops the reply for good, as it always did.
 *
 *   Negotiation    the phone offers `qandeel.live-call.v4` ahead of what it offered before; the server selects the highest
 *                  offered and echoes it. Under v4 the phone's HELLO carries `v: 4`; anything else is a violation.
 *   v3 inside v4   every v3 (and v2, v1) message exactly as it is.
 *   BARGE_IN       phone → server, unchanged on the wire. Its meaning under v4: the phone cut the reply locally (as
 *                  always) and the server HOLDS it. The server then decides by what the person's sound became:
 *                    - a committed turn → the reply is closed INTERRUPTED at what was heard (REPLY_END, as always);
 *                    - nothing (the utterance ended unrecognized, or the server heard no speech) → REPLY_RESUME.
 *                  The phone may send BARGE_IN again for the same reply after a REPLY_RESUME.
 *   REPLY_RESUME   server → phone `{ type, callTurnIndex, fromChunkSeq }`: the reply the phone cut plays on. The phone
 *                  lifts its cut of exactly that reply and admits its REPLY_AUDIO again from `fromChunkSeq` (the first
 *                  packet the server holds as not heard); the packets follow at once, with their original `chunkSeq` and
 *                  `offsetMs`. PLAYOUT goes on rising from the mark the phone sent at the cut. A REPLY_RESUME for a reply
 *                  the phone knows closed (a newer TURN_COMMITTED, its REPLY_END) or did not cut is ignored.
 *   Phone → server nothing new.
 */
import { MAX_TEXT_FRAME_BYTES, type ServerMessage } from './live-call.protocol';
import { parseClientMessageV3, type ClientMessageV3, type ServerMessageV3 } from './live-call.protocol-v3';

export const LIVE_CALL_PROTOCOL_V4 = 'qandeel.live-call.v4';
export const LIVE_CALL_PROTOCOL_V4_VERSION = 4;

export type ReplyResume = { readonly type: 'REPLY_RESUME'; readonly callTurnIndex: number; readonly fromChunkSeq: number };
export type ServerMessageV4 = ServerMessageV3 | ReplyResume;

/**
 * Parses one v4 client text frame: a HELLO with `v: 4` (answered as the v3 HELLO it otherwise is), or exactly a v3 message
 * other than HELLO. Anything else is null.
 */
export function parseClientMessageV4(text: string): ClientMessageV3 | null {
  if (text.length > MAX_TEXT_FRAME_BYTES) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value) && (value as { type?: unknown }).type === 'HELLO') {
    const m = value as Record<string, unknown>;
    if (m.v !== LIVE_CALL_PROTOCOL_V4_VERSION) return null;
    return parseClientMessageV3(JSON.stringify({ ...m, v: 3 }));
  }
  const v3 = parseClientMessageV3(text);
  return v3 && v3.type !== 'HELLO' ? v3 : null;
}

export function encodeServerMessageV4(message: ServerMessageV4 | ServerMessage): string {
  return JSON.stringify(message);
}
