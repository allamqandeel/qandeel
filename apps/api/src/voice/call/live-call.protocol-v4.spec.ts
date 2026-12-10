import { parseClientMessageV3 } from './live-call.protocol-v3';
import { encodeServerMessageV4, LIVE_CALL_PROTOCOL_V4, LIVE_CALL_PROTOCOL_V4_VERSION, parseClientMessageV4 } from './live-call.protocol-v4';

// RECOVERY-01 Task 10 — protocol v4: v3 plus REPLY_RESUME, server → phone only; the phone sends nothing new.
const HELLO = { type: 'HELLO', callId: '11111111-1111-4111-8111-111111111111', sessionId: '22222222-2222-4222-8222-222222222222', clientInstanceId: '33333333-3333-4333-8333-333333333333', resume: false };

describe('RECOVERY-01 Task 10 protocol v4', () => {
  it('is its own subprotocol and version', () => {
    expect([LIVE_CALL_PROTOCOL_V4, LIVE_CALL_PROTOCOL_V4_VERSION]).toEqual(['qandeel.live-call.v4', 4]);
  });

  it('accepts a HELLO only with v: 4, and every other v3 client message unchanged', () => {
    expect(parseClientMessageV4(JSON.stringify({ ...HELLO, v: 4 }))).toMatchObject({ type: 'HELLO', callId: HELLO.callId });
    for (const v of [1, 2, 3, 5, undefined]) expect(parseClientMessageV4(JSON.stringify({ ...HELLO, v }))).toBeNull();
    for (const message of [{ type: 'BARGE_IN', msgId: 4, callTurnIndex: 2, captureMs: 1000 }, { type: 'PLAYOUT', msgId: 5, callTurnIndex: 2, chunkSeq: 3, playedMs: 80 }, { type: 'HEARTBEAT', n: 1 },
      { type: 'MARK_ECHO', seq: 1, captureMs: null }]) {
      const text = JSON.stringify(message);
      expect(parseClientMessageV4(text)).toEqual(parseClientMessageV3(text));
      expect(parseClientMessageV4(text)).not.toBeNull();
    }
    expect(parseClientMessageV4(JSON.stringify({ type: 'REPLY_RESUME', callTurnIndex: 1, fromChunkSeq: 0 }))).toBeNull();
    expect(parseClientMessageV4('not json')).toBeNull();
  });

  it('REPLY_RESUME is exactly its three fields', () => {
    expect(JSON.parse(encodeServerMessageV4({ type: 'REPLY_RESUME', callTurnIndex: 5, fromChunkSeq: 170 }))).toEqual({ type: 'REPLY_RESUME', callTurnIndex: 5, fromChunkSeq: 170 });
  });
});
