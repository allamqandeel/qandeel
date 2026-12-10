# QANDEEL Live Call Protocol v4 — Reversible Interruption (REPLY_RESUME)

**Status:** implemented locally under RECOVERY-01 Task 10 (QRE-02), on the Product Owner's "Silent Reply Reliability — Final
PO Correction Authorization" (2026-12-10). Task 10 is open; this document describes the wire, it closes nothing.

v4 is v3 plus one server → phone message. v1, v2 and v3 are frozen and unchanged: a phone that does not offer v4 is answered
exactly as before, is never sent a v4 message, and its barge-in stops the reply for good, as it always did.

## Negotiation

The phone offers `qandeel.live-call.v4` ahead of what it offered before (Android `v4, v3, v2, v1`; iOS `v4, v3, v1`), and only
when its audio engine can lift its own cut. The server selects the highest offered and echoes it. Under v4 the phone's HELLO
carries `v: 4`; anything else is a protocol violation.

## What changes

| Message | Direction | Under v4 |
|---|---|---|
| `BARGE_IN` | phone → server | Unchanged on the wire. The phone still cuts the reply locally at once and sends its final `PLAYOUT` first. The server now **holds** the reply instead of stopping it. It may be sent again for the same reply after a `REPLY_RESUME`. |
| `REPLY_RESUME { type, callTurnIndex, fromChunkSeq }` | server → phone | The reply the phone cut plays on. The phone lifts its cut of exactly that reply and admits its `REPLY_AUDIO` again from `fromChunkSeq`; those packets follow at once with their original `chunkSeq` and `offsetMs`. `PLAYOUT` keeps rising from the mark sent at the cut. |

## How the server decides

After a `BARGE_IN` the reply is held: nothing more of it is sent, no new synthesis is asked for, and what was already
generated and synthesized is kept. The decision is the outcome of the person's own utterance, by the existing turn lifecycle
(no word list, no added pause):

- **A turn is committed** (the person's words, or a typed message): the interruption is confirmed. The onset is recorded,
  the reply is stopped and closed `INTERRUPTED` at what was heard (`REPLY_END`), exactly as before v4.
- **The utterance ends and nothing was recognized** (the existing 800 ms commit silence, then the recognizer's final):
  `REPLY_RESUME` from the first packet not heard.
- **The server heard no speech at all** after the onset (a false detection): `REPLY_RESUME` once the same 800 ms has passed
  on the call clock since the onset.
- **The connection or the call is going**: the interruption is confirmed (nothing resumes on a later connection).

A resumed reply is never regenerated and never synthesized again: the packets sent are the ones already produced.

## Phone rules

- `REPLY_RESUME` is honoured only for the reply the phone cut for a speech onset, and only while the server has not closed
  it. After a newer `TURN_COMMITTED`, after that reply's `REPLY_END INTERRUPTED`, for a reply that was not cut, or while the
  call is held by another call, it is ignored and that reply's packets stay refused.
- The native ledgers (`ReplyLedger.kt`, `ReplyLedger.swift`) apply the same rule: only the newest reply, only when it is the
  one the last cut struck; a chunk already admitted is never admitted twice.

## Recording

The QANDEEL track records a resumed reply's later part at the call-clock position where it was really heard, with a
`NOT_SPEAKING` gap for the suspension. The exchange's stored clock start and heard mark keep their existing meaning; the
heard mark stays the amount of the reply's audio that was heard.
