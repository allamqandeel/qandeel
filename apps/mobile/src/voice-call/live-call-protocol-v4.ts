/**
 * RECOVERY-01 Task 10 (QRE-02, reversible interruption) — the phone's side of Live Call protocol v4
 * (`docs/voice/QANDEEL_LIVE_CALL_PROTOCOL_v4.md`): v3 plus REPLY_RESUME, server → phone only. v1 – v3 are unchanged.
 *
 *   REPLY_RESUME  the reply the phone cut for a speech onset plays on: no turn followed the onset. The phone lifts its cut
 *                 of exactly that reply and admits its REPLY_AUDIO again from `fromChunkSeq`.
 */
import { MAX_TEXT_FRAME_BYTES } from './live-call-protocol';
import { parseServerMessageV3, type ServerMessageV3 } from './live-call-protocol-v3';

export const LIVE_CALL_PROTOCOL_V4 = 'qandeel.live-call.v4';
export const LIVE_CALL_PROTOCOL_V4_VERSION = 4;

export type ReplyResumeMessage = { readonly type: 'REPLY_RESUME'; readonly callTurnIndex: number; readonly fromChunkSeq: number };
export type ServerMessageV4 = ServerMessageV3 | ReplyResumeMessage;

const MAX_U32 = 0xffff_ffff;
const isU32 = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_U32;

export function parseServerMessageV4(text: string): ServerMessageV4 | null {
  if (text.length > MAX_TEXT_FRAME_BYTES) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value) && (value as { type?: unknown }).type === 'REPLY_RESUME') {
    const m = value as Record<string, unknown>;
    const keys = Object.keys(m);
    if (keys.length !== 3 || !isU32(m.callTurnIndex) || !isU32(m.fromChunkSeq)) return null;
    return { type: 'REPLY_RESUME', callTurnIndex: m.callTurnIndex, fromChunkSeq: m.fromChunkSeq };
  }
  return parseServerMessageV3(text);
}
