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

## Addendum — DEC-20 (PO Final Corrective Round, 2026-12-15)

DEC-20 binds over the definition above wherever they differ. Checked against the same governing texts before the
protected call path was changed. No protocol field, message, close code or end reason is added. Queue order, permits,
endpointing, the 800 ms commit, latency rules and the 3 s transport silence are unchanged. Every change below is a
reading of the conversation's state; none moves a turn.

| DEC-20 rule | What the code does now | Contract check |
|---|---|---|
| A recognizer failure is not real silence, and it is handled | **What the contracts do on recognizer failure.** They decide only the reconnect: a new connection opens a new ASR session and a new ledger row (§4.2 / G-03, `begin_ai_provider_call_v3`). The code adds a degrade: the speech turn path stops (`MAX_PENDING_RECOGNITION_MS`: "beyond it the turn path stops"), while the call records, typed turns are still answered, and the person can END. Neither the contracts nor the code reopen a recognizer inside a connection or end the call. **Before:** the clock was held ACTIVE for as long as the recognizer stayed failed, so the only bound left was the 60-minute maximum. **Now:** the server's VAD, which runs on the decoded uplink whatever the recognizer does (§5.1), stands in for the recognizer. Any sound it hears is ACTIVE, and its onset restarts the clock, because it may be speech nobody can hear. Only the VAD's silence, with nobody else active, counts. The failure path therefore terminates: after 5 minutes of real silence, at END, or at the 60-minute maximum while sound keeps arriving. A recognizer still opening stays a technical delay; its own 5 s start timeout and `MAX_PENDING_RECOGNITION_MS` bound it, after which it is failed | **Compatible.** §5.1 already makes the server VAD the authority for the end of speech. Nothing new is sent and no turn changes. **Not decided by the contracts (reported):** whether a recognizer that died inside a connection should be reopened in that connection (a new ASR session and ledger row, as on a reconnect), or the person told (new Copy-Gated copy). |
| MUTE is not conversational activity | MUTE and UNMUTE reset nothing, as before. The connection now tells the stream when the phone is muted (`conversationState({ muted })`). While muted, no uplink arrives (audio while muted is a violation), so three things that wait only on the person's uplink are not activity: an open utterance, words awaiting its commit silence, and a reply held for a speech onset. Before, words said just before a MUTE froze the endpointer and held the clock for the whole mute. QANDEEL's own activity, a turn waiting for its commit and the technical delays still count | **Compatible.** The MUTED recording gap and the uplink rules are unchanged |
| 5 minutes of real silence, at most 1 s technical slack | Unchanged clock. Activity resets it exactly. A transition out of ACTIVE is read at the next 1 s probe, and the end is armed for exactly what is left, so the end lands at most 1 s after the 5 minutes | **Compatible** (same server end, `SERVER_ENDED`, not at max length) |
| A successful reconnect starts a fresh clock | As before: the connection that holds the call again starts from zero. It also opens its own speech stream, which means a fresh recognizer | **Compatible** (P5, §4.2) |
| NOT approved: a lost playout-end confirmation keeping the call alive to 60 minutes | **Before:** a reply was ACTIVE until it closed, and it closes PLAYED_OUT only on the phone's final PLAYOUT. **Now** (`CallReply.active`, `CALL_PLAYOUT_BOUND`): once all of a reply's audio is produced, it is ACTIVE only while that audio can still be playing, plus 3 s, or while its finish or close is being written (bounded retries, about 7.75 s). The bound uses only what the protocol already carries. First, the known duration: each REPLY_AUDIO packet is one whole 20 ms Opus frame (`offsetMs = chunkSeq × 20`, i.e. bytes / (24 kHz × 2) of its PCM), so a packet sent at t plays by max(end, t) + 20 ms. Second, the phone's own progress: each PLAYOUT (every 200 ms of played audio) re-reads the end as now + (audio sent − playedMs), so a late phone moves the bound later. The 3 s margin is `LIVE_CALL_LIMITS.silenceTimeoutMs`: on a live connection a phone's frame arrives within it, or the call is RECONNECTING and the clock does not run. A resumed reply (REPLY_RESUME) counts from the resume. The call ends at most at bound + 5 min + 1 s. The exchange itself is untouched: still open, closed by the next turn, the call's end or the sweep, and a late PLAYOUT still closes it PLAYED_OUT (P1–P3) | **Compatible.** G-07 and §7's "heard = what the phone confirmed" are unchanged, and the bound decides no mark, track or close. A reply really still playing keeps resetting the clock through its PLAYOUTs |

Tests:
- `apps/api/src/voice/call-turn/call-reply.playout-bound-dec20.spec.ts`
- `apps/api/src/voice/call-turn/live-call-turn.call-silence-dec20.spec.ts`
- `apps/api/src/voice/call/live-call.call-silence-dec20.spec.ts`

One DEC-02 engine test was declared re-anchored (a failed recognizer: ACTIVE becomes VAD-read).

## Addendum — G2 Closure §5 Recognizer recovery (PO Final Decisions, 2026-12-15)

§5 decides what the DEC-20 row above reported as not decided by the contracts. A recognizer that dies inside a connection is
reopened in that connection (a new ASR session and ledger row, as on a reconnect) under `RECOGNIZER_RECOVERY`
(`apps/api/src/voice/call-turn/recognizer-recovery.ts`). Its time is a technical delay (ACTIVE, muted or not) and never
counts as silence. The 5-minute rule and its 1 s slack are unchanged. The DEC-20 VAD reading of a failed recognizer now
applies only when recovery is exhausted, and then for no longer than the server end takes: the call ends FAILED through
the existing server end, and the phone shows the approved STOPPED notice (LCE-20). No protocol field, message, close code
or end reason is added. The person is never asked to reconnect.

Tests:
- `apps/api/src/voice/call-turn/live-call-turn.recognizer-recovery.spec.ts`
- `apps/api/src/voice/call/live-call.call-recognizer-recovery.spec.ts`

The DEC-20 engine spec was declared re-anchored: its VAD-reading scenarios now run with no recovery attempt left.
