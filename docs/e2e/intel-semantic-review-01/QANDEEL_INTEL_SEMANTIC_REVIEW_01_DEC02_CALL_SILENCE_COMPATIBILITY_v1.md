# DEC-02 — live call ends after 5 minutes of real two-sided silence — compatibility with the governing call contracts

Checked 2026-12-15, before any change to the protected call path (PO DEC-02: "verify compatibility with the governing
contracts before modifying the protected call path"). Governing texts:
- `docs/canonical-authority/preserved-execution-contracts/S8B-05_S8B-06_INTEGRATED_LIVE_CALL_CONTRACT_v1.2_FINAL_FOR_PO_EXECUTION_APPROVAL.md`
  (v1.2), and
- its amendment `S8B-05_CONTRACT_v1.2_AMENDMENT_DEC-R1-1_O3B_TIMING.md`.

| Contract clause | What it says | The silence end |
|---|---|---|
| §5 call state (`:548-555`) | `end_reason ∈ USER_ENDED / PEER_LOST_AFTER_GRACE / SYSTEM_INTERRUPTED / FAILED / SERVER_ENDED`; the server alone decides; `ENDED` is final | **Compatible.** The server decides and ends with the existing `SERVER_ENDED`. No new reason, no protocol change |
| D-05-06 (`:41`, `:1117-1119`) | A maximum length of 60 minutes, ending `SERVER_ENDED` with a clear line; T-5 / T-1 `CALL_ENDING` notices | **Compatible.** A different, earlier server end. `at_max_length` stays false, so the phone and the durable record never call it the length limit. The silence end has no T-5 / T-1 notice: those are for the length limit, and DEC-02 asks for none |
| D-05-02 / D-05-03 (Copy Gate) | Spoken lines and notices of the call are Copy-Gated | **Compatible, with no new copy.** The phone already shows its approved `STOPPED` notice for a `SERVER_ENDED` that is not at the length limit (`apps/mobile/src/call/call-owner.ts:213-219`). A dedicated line (e.g. "ended after 5 minutes of silence") would be new copy for the Copy Gate; none is added |
| Turn controller, endpointing (`:614-625`), the amendment's timing | 500 ms finalize, 800 ms commit, queue order, permits, latency rules | **Untouched.** The silence clock only reads those states. It changes none of them (binding constraint on the queue order, permits and latency) |
| Transport silence (`LIVE_CALL_LIMITS.silenceTimeoutMs` 3 s, close `4008 SILENCE`) | No inbound frame for 3 s = the connection is lost (→ `RECONNECTING`, grace) | **Different thing, untouched.** Audio frames keep arriving during conversational silence |
| Recording / Replay (CA-05-04, S8B-07) | The recording follows the call authority; `NOT_SPEAKING` gaps for QANDEEL | **Compatible.** The end goes through the same `store.end` as every server end, so recording finalisation and the finished-call record are unchanged |

## What counts as silence (DEC-02)

The clock runs only while **all** of the following hold. Any activity resets it to zero:
- the call is `ACTIVE`, and **not** `CONNECTING` or `RECONNECTING`. A reconnection is never silence, and the clock does
  not run while the person is disconnected;
- the person is not speaking: no recognised speech (partial or final) arrived, the turn is `LISTENING` with nothing
  pending, and no `TEXT_TURN` arrived;
- QANDEEL is not speaking: no reply audio is being sent or played;
- no reply is being generated or awaited (`FINALIZING`, `PENDING_COMMIT` or reply pending): waiting for a reply is
  never silence;
- no technical delay is in progress (a provider retry, a recognizer reconnect).

When the clock reaches **5 minutes** (a configurable governed value, `LIVE_CALL_LIMITS`), the server ends the call with
`SERVER_ENDED`. Episode rule: a call is one episode (0240); its end closes that episode, never the topic (DEC-02).
