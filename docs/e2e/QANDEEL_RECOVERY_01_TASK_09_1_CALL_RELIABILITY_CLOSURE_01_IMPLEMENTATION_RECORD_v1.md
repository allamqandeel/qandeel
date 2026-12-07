# QANDEEL RECOVERY-01 Task 9.1 — `CALL-RELIABILITY-CLOSURE-01`: Implementation Record v1

**Status:** `IMPLEMENTED LOCALLY / VERIFIED LOCALLY / READY FOR CONTROLLED TASK 9 INTEGRATION — NOT PUSHED — NOT MERGED — NOT CLOSED` (2026-12-07).

This is a candidate record. It is not a closure (BG-09). Nothing in it binds until the Product Owner accepts it and the
change is integrated after Task 9.

- **Branch:** `recovery/call-reliability-closure-01`, in the worktree `E:\t91call`, from `main` `f86d817d` (Task 8's merge).
- **Commits:** local only (§16). Not pushed; no pull request; no GitHub CI started.
- **Authority:** the Product Owner's *Parallel Local Implementation Directive v1.0* (2026-12-07). It authorizes local
  audit, local implementation, free local tests, local commits and this record. It does not authorize:
  - a push, a pull request, a merge or a deployment;
  - a hosted migration;
  - a paid provider request, or any provider, quota, IAM or billing change;
  - Task 10.
- **Integration order:** Task 9 → Task 9.1 → Task 10. Task 9's worktree (`E:\t9id`) and branch were not touched. They
  were read only through `git` objects (§9).
- **Migration:** none. No database object changes.
- **Evidence outside the repository:** `E:\QANDEEL_REPORTS\CALL-RELIABILITY-CLOSURE-01\` holds the negative-control
  outputs, the long-run metrics and the network-guard logs. All of it is content-free.

## 1. What the person gets

| Item | Before | After (local) |
| --- | --- | --- |
| `QAN-BL-VOICE-13` | On a slow phone, a call whose first socket closed before HELLO ended about 0.6 s in. | The call reconnects inside the 30 s grace and begins. |
| `QAN-BL-VOICE-12` | A reply the server closed kept playing, and the next reply queued behind it (HONOR: a 12 s reply took 23.5 s). | The phone stops the closed reply at once. The next reply plays on time. |
| `QAN-BL-VOICE-10` | Under load, one quick retry. A burst of 429s silenced all speech on the instance for 30 s. Speech lost part-way was silent. Failures were invisible to operators. | Bounded backoff with jitter, honouring Retry-After. A 429 no longer opens the breaker. Speech lost part-way is followed by the approved recovery line. Every failure class is counted. |
| `QAN-BL-VOICE-09` | A connection that resumed in the last minute could say «The call stopped» at the 60-minute end. | The resumed connection learns the end time, so the end says LC-05. |

## 2. Audit matrix

| ID | Demonstrated cause (code) | Correction | Files | Proof | Negative control | State |
| --- | --- | --- | --- | --- | --- | --- |
| `VOICE-13` | `live-call-client.ts` set its resume flag when a **socket opened**, not when the server **began** the call. A socket lost before any STATE was retried as `HELLO resume:true`. 0189 answers a resume of a call it never began `NOT_FOUND`, so the server refused (4004) and the refusal ended the call. | The flag (`begun`) is set by a STATE CONNECTING / ACTIVE. Until then a new socket begins again; 0189 makes a begin idempotent for the same call. A refusal stays terminal and the 30 s grace still bounds retries. A hang-up before the call began ends locally and opens no socket. | `apps/mobile/src/voice-call/live-call-client.ts` | 6 tests in `live-call-client.test.ts` (describe `QAN-BL-VOICE-13`) | 5 of the 6 fail on the unmodified client | IMPLEMENTED — VALIDATION OPEN |
| `VOICE-12` | `live-call-session.ts` cut audio only on its own barge-in and on a sent text. `REPLY_END INTERRUPTED` and a newer USER commit were not cuts, so the native ledger played the closed reply's queued packets in FIFO order before the next reply. | The session treats the server's close as a cut through the engine's existing local cut: at `REPLY_END INTERRUPTED`, at a newer USER `TURN_COMMITTED`, and, on a resumed connection that saw neither, before the first packet of a newer reply. The cut is quiet (no BARGE_IN, no PLAYOUT). A reply's own end (COMPLETE, WITHHELD_TAIL, FAILED with its line) is never a cut. No native change. | `apps/mobile/src/voice-call/live-call-session.ts` | 6 tests in `live-call-stale-reply.test.ts`, with a ledger model that mirrors the native rules | The HONOR case and the resume case fail unmodified (500 and 250 stale packets played) | IMPLEMENTED — VALIDATION OPEN (PO behaviour decision D-T91-1; physical-phone proof) |
| `VOICE-10` | `call-reply.ts`: at most 2 attempts, the second after 200 – 600 ms. The admission slot was held through the wait, and the wait could not be aborted. A 429 counted toward the breaker (5 in 60 s opened it for 30 s on the instance). A segment lost after audio left silence. Voice notes recorded COMPLETE when audio stopped short. Signals were dropped by the allowlist (§5.1). | Shared policy `speech-retry.policy.ts`: exponential backoff with equal jitter (0.5 – 1, 1 – 2, 2 – 4 s), Retry-After as a floor (≤ 4 s, otherwise no retry). Calls: up to 4 attempts inside a 3 s budget for the first segment and 7 s for later ones; slot held per attempt only; the wait ends at the abort; an open breaker or full queue is waited out inside the budget. The breaker ignores 429. Speech lost part-way: the SPEECH line follows the spoken audio. Voice notes: short audio finishes WITHHELD_TAIL. | `speech-retry.policy.ts`, `speech-synthesis.adapter.ts`, `speech-admission.guard.ts`, `vertex-speech/*`, `listen/*`, `live-reply/live-reply.service.ts`, `call-turn/call-reply.ts`, `voice.module.ts` | 10 call-reply tests, 4 policy tests, adapter tests, the long run (§6) | 4 in-place reverts, each failing its test (§7) | IMPLEMENTED — VALIDATION OPEN (paid validation, PO decisions D-T91-2..5) |
| `VOICE-09` | `live-call.connection.ts` sent its ACTIVE STATE (activation and resume) **before** the lease renewal that reads `endsAt`, so the STATE carried null. A connection resuming after T-1 got no CALL_ENDING. The phone did not read `endsAt` from the ENDED STATE. | The renewal runs first; the ACTIVE STATE carries `endsAt`; no ACTIVE STATE is sent when the renewal finds the call fenced or ended. The phone reads `endsAt` from any STATE, ENDED included. T-5 / T-1, the policy, the record (D6) and the end are unchanged. | `live-call.connection.ts`, `apps/mobile/src/call/call-owner.ts` | 2 server tests (the real order: a resume after T-1, with the manual clock) and 3 phone tests | The two server tests and the late-rejoin phone test fail unmodified | IMPLEMENTED — VALIDATION OPEN |

**Correction to a commit message.** `9b461ed8` says "the HONOR 4008". The 4008 came from the iOS Targeted Gate's ITG-02
on `16596852` (backlog `QAN-BL-VOICE-13`), not from HONOR. The commit is local and is not rewritten; this record is the correction.

**VOICE-13's end reason.** The gate's client log was never captured, so the iOS evidence for the end reason is still
missing. What is established is that the code path above produces the observed end in about the observed time, and that
it fails its tests before the fix. The iOS-simulator proof under load (§12.2) is still required by the exit criterion.

## 3. Anti-duplication matrix

| Concern | Existing holder | Relation |
| --- | --- | --- |
| Lost turns after line 400 | `QAN-BL-VOICE-11` (tombstone) | Not reopened. The long run uses the infinite numbered source and crosses line 400 (§6). |
| Recovery line for a reply that produced nothing | CTKL-01 (installed CALL-RECOVERY set) | Reused unchanged. Only its placement after spoken audio is new (Copy Gate, §11). |
| Listen F-01 | `NOT_INSTALLED` (D-05-02) | Untouched. |
| iOS gate log collector (`getpwuid_r`) | `QAN-BL-CI-04` scope | Not repaired here. It is needed for VOICE-13's exit criterion (§12.2). |
| Barge-in rules and the native ledger | S8B-05 / S8B-06 | Unchanged. VOICE-12 uses the existing `cutReply`. |
| Task 8 voice and performance | `VOICE-RECOVERY` | Unchanged (§8). |
| Task 9 reply intents and telemetry | `RECOVERY-01` Task 9 | Overlap in one file only (§9). |

## 4. Corrections in detail

### 4.1 VOICE-13 (`9b461ed8`)
- `begun` replaces `everConnected`. `open()` sends `resume: this.begun`.
- `end()` marks `ending`. A call that never began and has no socket finishes `LOST` locally.
- `lost()`: after the REFUSED check, an ending call that never began finishes `LOST`.
- **Residuals:**
  - R-5: a call lost while CONNECTING, after the server began it, still ends FAILED by 0189's contract.
  - A possible `NOT_AVAILABLE` notice for a call that never started is a proposal only (D-T91-6).

### 4.2 VOICE-12 (`bd925f0e`)
- New session event `staleReplyCut` with cause `COMMITTED | REPLY_END | NEWER_REPLY`. Counter `counters.staleReplyCuts`
  (content-free).
- `queuedTurn` and `cutThrough` track which reply is still queued. `quietCut()` announces the forced barge-in as quiet
  before asking the engine, so no BARGE_IN is sent. The text cut shares it.

### 4.3 VOICE-10 (`9a97421a`)
- **Values:** `retryBaseMs 1000`, `retryCapMs 4000`, `retryAfterMaxMs 4000`; calls `maxAttempts 4`, budgets 3 s / 7 s.
  All are PROPOSED (amendment A-1).
- **Retry-After:** read from the header only (delay-seconds or an HTTP-date), never from a body.
- **Unchanged:** what may be retried at all (before audio, a known transient failure, never a timeout or UNKNOWN), the
  voice, the model and every other limit.
- **The tail line:**
  - It uses the existing SPEECH line (`CALL-R-01`, or `CALL-R-EN` by language), with `chunkSeq` continuing after the reply.
  - It is written to the QANDEEL track after the reply and never stored as the reply. The exchange closes WITHHELD_TAIL
    with only what was heard.
  - No line plays when the person is speaking again, when the reply was interrupted, or when the brain withheld the tail.
- **Voice notes:** keep 2 attempts (0188's CHECK), with the new backoff. Short audio becomes WITHHELD_TAIL. The phone
  accepts WITHHELD_TAIL already (`LIVE_REPLY_STATES`) and does not branch on it, so nothing visible changes.

### 4.4 VOICE-09 (`ec776c9e`)
- On resume and on activation: `await renewLease()`; if the phase is no longer ACTIVE, nothing is sent; otherwise
  `sendState('ACTIVE')` with `endsAt`.
- **Residual R-6:** a resume that finds the call already ended carries no `endsAt` (the ENDED path).
- **Accepted design consequence:** after an app reopen, the phone's T-1 cue is scheduled from the resumed `endsAt`, so it
  may play late. The engine's de-duplication prevents a repeat.

## 5. WP-E — observability, long run, integrity, preservation

### 5.1 Telemetry allowlist (`05145133`)
`recordOperationalOutcome` drops any pair outside `OPERATIONAL_OUTCOMES`. Three domains were missing or incomplete:
- `VOICE_LIVE_CALL_TURN` (the turn engine and the call reply) was **absent**. Every commit, recognition, barge-in,
  synthesis, retry and failure-line signal was dropped.
- `VOICE_LIVE_REPLY` (the voice note's live reply) was **absent**.
- `VOICE_LIVE_CALL` lacked `clock_slot` and `clock_echo`.

The relation now holds exactly what the code emits. Outcome words only: never a person, call, turn, word, segment,
duration or provider text. `voice-live-call-telemetry.spec.ts` quotes the relation independently and checks it two ways:
the implementation emits exactly that relation, and a scan of the emitters' source finds no signal outside it.

- **Negative control:** with the old allowlist, the exact-relation test (63 legal pairs dropped) and the retry-label test
  fail.
- **Limit of that control:** the source scan passes either way, because it compares the source with the spec's own
  quoted relation. It guards against future drift, not this bug.
- **Not covered:** `VOICE_LIVE_NOTE`, the live voice-note transcript domain, is also absent. It is outside this task's items
  and is recorded as residual R-1.

### 5.2 The long synthetic call (`367e1928`, `1b27d6fa`)
`live-call-turn.reliability-long-run.spec.ts` runs on the production `LiveCallTurnEngine`:
- 70 exchanges;
- the infinite `numberedCallLines` source from line 360 (lines 360 – 429, so it crosses line 400);
- a dropped connection and a resume on epoch 2 halfway;
- seven fault cases, each drawn 10 times:
  0. clean;
  1. two 429s with a 10 ms Retry-After, recovered;
  2. the first segment never recovers (429), so the SPEECH line plays;
  3. the second segment never recovers, so the line plays after speech;
  4. the person barges in;
  5. REJECTED, never retried;
  6. a 429 whose Retry-After is past the bound, never retried.

The production retry function runs at a scaled clock (milliseconds for seconds).

It asserts that:
- every utterance commits, in order;
- every exchange closes once, in its case's state;
- attempts stay bounded;
- the call's 429s never open the shared breaker;
- the QANDEEL track never goes back, across both connections;
- every operational outcome is one the relation holds;
- commit latency stays under 1 s.

- **Negative control:** against the pre-WP-E allowlist, all 360 of the run's signals are dropped and it fails.
- **Earlier draft:** it injected 5xx faults and failed on exchange 5, because the breaker opened after 8 unrecovered
  5xx in a few seconds and refused the next reply. That is the designed §9.3 behaviour for 5xx, so the never-recovering
  faults are now 429s. A sustained 5xx outage still opens the breaker by design.

Measured (content-free; `long-run-metrics.json`, run of `1b27d6fa`):

| Metric | Value |
| --- | --- |
| Exchanges / connections | 70 / 2 |
| Closed by state | COMPLETE 20 · FAILED 30 · WITHHELD_TAIL 10 · INTERRUPTED 10 |
| Synthesis requests / segments asked | 195 – 199 / 115 – 119 (varies by run) |
| Requests per reply | 2.79 – 2.84 (2.0 on a clean reply) |
| Retry amplification (requests ÷ segments) | 1.67 – 1.70, with 4 of 7 cases faulted |
| Commit latency (silence → commit) | p50 15 – 16 ms, max 18 ms |
| Signals | commit:success 70 · synthesis_retry scheduled 80 / recovered 10 / exhausted 30 · synthesis provider_failure 40 · failure_line played 30 / played_after_speech 10 · barge_in:success 10 |
| Heap delta | not meaningful (+16 MB and −36 MB on two runs; GC-dominated). NOT MEASURED. |

**Observation (residual R-3, not owned):** segments are synthesized two at a time. When the first segment fails, the
second was sometimes already requested, and its audio is never played (up to 9 such requests in 30 failed replies, by
segment count). This
behaviour predates the task. Segment coalescing (D-T91-5) would reduce it.

### 5.3 Recording, Replay and Export integrity
- **Unit level, PASS:**
  - The QANDEEL track stays strictly ordered through faults, failure lines and a reconnect (§5.2).
  - The tail line is on the track after the reply.
  - The stored text is only what was heard (call-reply spec: WITHHELD_TAIL text = the first segment).
  - A FAILED exchange stores no reply text.
- **Database level, NOT TESTED:** no local database is available on this machine, and this task has no migration. The
  Replay and Export proofs run against a database: `verify-migration-0195/0196/0209` and `prove-0196-*`.
- `prove-0187-listen-fake-vertex.mjs` changed only in its route stub (the old jitter floor became `retryBaseMs / 2`). Its
  syntax is checked (`node --check`), but it was **not run** (it needs `DATABASE_URL` and PostgREST).

### 5.4 Task 8 preservation
- The voice stays `en-us-cruz`.
- No file under `speech-rendering/` changed, and no performance, style or hint path changed.
- The call reply still sends each segment with its performance style. Only its retry schedule changed.
- `s8b-04-qandeel-voice-contract` passes 14 / 14.
- **Verdict:** PASS (static and unit).
- **NOT TESTED:** the audio itself, which would need a paid request.

## 6. Verification

Every free run used the deny-all network guard `scripts/t9-1/deny-network-guard.cjs`, preloaded through `NODE_OPTIONS`:
- it refuses any socket, DNS lookup, HTTP(S), HTTP/2 or fetch to a host other than loopback;
- it deletes provider, database and proxy variables from the environment;
- it logs each refusal (class only).

Its self-test refused 3 of 3 external attempts and allowed loopback. The guarded full API run created **no** refusal log:
nothing was attempted. No `.env` exists in the worktree.

| Check | Result |
| --- | --- |
| API `tsc --noEmit` | PASS (exit 0) |
| Mobile `tsc --noEmit` | PASS (exit 0) |
| API Jest, full, guarded (on `367e1928`) | PASS — 384 suites; 8,735 passed, 1 skipped (pre-existing), 0 failed; exit 0 |
| Mobile Jest, full, guarded (mobile code final since `ec776c9e`) | PASS — 374 suites; 4,601 passed, 3 skipped (pre-existing), 0 failed; exit 0 |
| Root contract tests, all 267 files (`tests/`, `database/tests/`), on the final code | PASS — 264 files pass under the guard (3,294 assertions); the 3 the guard breaks pass unguarded (§6.1) |
| `npm run test:task-closure-governance-contract` | PASS — 25 / 25 |
| DB verifiers / PostgREST proofs | NOT TESTED (no local database) |
| GitHub CI | NOT STARTED (not authorized) |
| Physical phone / iOS simulator | NOT TESTED (procedures prepared, §12) |
| Paid provider | NOT TESTED (not authorized; proposal §13) |

### 6.1 Root contracts and the final runs
Four root-contract assertions failed on the first run. All four were caused by this task's own changes, and are now fixed
(`1b27d6fa`):
1. **`s8b-05-live-call-contract`:** the failure-line guard pinned "never after reply audio".
   - Re-anchored with a declared note: after audio, only the SPEECH line of a failed segment plays.
   - The finish stays the only caller (2 call sites, pinned).
2. **`s8b-06-cp3-call-ui-contract`:** pinned `textCuts`. Re-anchored to the shared `quietCut()`, with a declared note.
3. **`s8b-05-live-call-contract`:** `call-reply.spec.ts` imported the Vertex config. The production retry values are now
   quoted in the spec, and the adapter spec pins them.
4. **`s8b-02-voice-foundation-contract`:** the long-run spec read `process.env`, and `speech-retry.policy.spec.ts`
   imported the Vertex config. Metrics now go to an optional operator reporter (`scripts/t9-1/long-run-report.setup.cjs`),
   and the values are quoted.

**Final runs:**
- The three specs changed in `1b27d6fa` (`call-reply.spec.ts`, `speech-retry.policy.spec.ts`, the long run) were rerun on
  their own after that commit: 3 suites, 31 passed. API `tsc` stayed at exit 0.
- **All 267 root contract files, guarded:** 3,294 passed and 3 failed. All three failures come from the guard itself, and
  each passes unguarded:
  - `s8b-01-voice-bench-harness` asserts the exact error its own spend guard throws, and the deny-all guard refuses
    first: 50 / 50 unguarded.
  - `qan-inf-03` runs `expo-doctor`, which needs the network: 6 / 6 unguarded.
  - `forward-safety` mirrors the repository and runs every contract inside the mirror, including those two: 35 / 35
    unguarded.
- **The refusals:** the guard refused 12 outbound attempts in the sweep and 21 in the doc-contract run. Nothing left the
  machine. The log names the script only from the moment that field was added: those 9 lines name `expo-doctor.js`. The
  earlier lines name no script. No failure other than the three above depended on a refusal: every other file passed
  under the guard. The guarded Jest runs of this task's code logged no refusal at all.
- **Doc contracts:** the 36 files that read the backlog or the locators pass on these doc edits, apart from the guarded
  `forward-safety` above.

## 7. Negative controls

Each control was an in-place revert, followed by a restore. No stash was used. Outputs are in
`E:\QANDEEL_REPORTS\CALL-RELIABILITY-CLOSURE-01\negative-controls\`.

| Control | Result before the fix |
| --- | --- |
| VOICE-13 client unmodified | 5 of 6 tests fail |
| VOICE-12 session unmodified | the HONOR and resume tests fail (500 / 250 stale packets played) |
| VOICE-09 server unmodified | 2 server tests fail |
| VOICE-09 phone unmodified | the late-rejoin test fails |
| VOICE-10 attempts back to 2 | the HONOR 429-burst test fails |
| VOICE-10 no tail line | the part-way test fails |
| VOICE-10 voice-note state back to COMPLETE | 2 tests fail |
| VOICE-10 429 counted by the breaker again | the breaker test fails |
| WP-E old allowlist (spec) | 2 of 3 fail (63 pairs dropped; the retry label dropped) |
| WP-E old allowlist (long run) | fails: 360 of 360 signals dropped |

The slot-release test (VOICE-10) had **no** negative control run, so the claim rests only on the passing test.

## 8. Performance and consumption — before / after

| Aspect | Before (`f86d817d`) | After (local) |
| --- | --- | --- |
| Attempts per call segment | ≤ 2 | ≤ 4, and only while the wait ends inside 3 s (first) / 7 s (later) |
| Wait before a retry | 200 – 600 ms, fixed range | 0.5 – 1 s, 1 – 2 s, 2 – 4 s (equal jitter); Retry-After as a floor, ≤ 4 s |
| Admission slot during the wait | held | released |
| Abort during the wait | waited out | ends at once |
| 429 and the breaker | counted (5 in 60 s → 30 s off for the instance) | not counted; 5xx / network / timeouts still counted |
| Clean reply | 1 request per segment | unchanged (no added latency on success) |
| First Audio when the first segment fails and never recovers | line after ~0.2 – 0.6 s | line after up to 3 s (the first-segment budget) |
| Speech lost part-way | silence | the SPEECH line after the spoken part |
| Ledger | one row per attempt | unchanged (each attempt its own row; 0190 has no cap) |
| Operator visibility | call and live-reply signals dropped | counted (outcome words only) |

**Cost:**
- **Worst case:** a reply's request count is bounded at 4 × segments (before: 2 × segments).
- **Unknown:** whether a refused (429) request is billed is **not established**. The ledger records refused attempts as
  ABSENT usage.
- **Synthetic run:** the long run measured 2.8 requests per reply under heavy injected faults, against 2.0 when clean.
- **Real rate:** the real 429 rate under the new pacing is unknown until the paid validation (§13).

## 9. Overlap register

| With | Where | Nature | Handling |
| --- | --- | --- | --- |
| Task 9 (`dac04cd2`) | `apps/api/src/observability/telemetry.service.ts` | Both add entries to `OPERATIONAL_OUTCOMES` (Task 9 after `VOICE_REPLY_CHANNEL`, Task 9.1 at `VOICE_LIVE_CALL`). | `git merge-tree --write-tree dac04cd2 1b27d6fa`: **clean** (no conflict). Re-run `voice-live-call-telemetry.spec.ts` after integration. |
| Task 9 | `tests/s8b-05-live-call-contract.test.mjs` | Task 9 widens the migration window (0233). Task 9.1 re-anchors the failure-line assertion. | Different hunks; the trial merge is clean. |
| Task 9 | `apps/api/src/conversation/live-call-reply.service.ts` | Task 9 changes the call's conversation (reply intents). Task 9.1 changes only the speech side (`call-reply.ts`). `LiveCallConversation` is unchanged by 9.1. | Run the long run and `call-reply.spec.ts` after integration. |
| Task 9 | the backlog, `QANDEEL_CURRENT_STATE.md`, `QANDEEL_PROJECT_MAP.md`, `QANDEEL_PRODUCT_ROADMAP.md` | Task 9 prepends at the top and edits §2 and the end. Task 9.1 edits the owned items' entries and the Task 9.1 lines. | Placed in separate hunks; recheck with `merge-tree` at integration. |
| Task 9's migration 0233 | — | Task 9.1 has no migration. | None. |
| Task 10 | — | Not started. Nothing of Task 10 is touched. | — |

## 10. Candidate controlled amendments (none binds until accepted)

- **A-1 (S8B-04 §9.3):** the speech retry policy:
  - exponential backoff with equal jitter (base 1 s, cap 4 s);
  - Retry-After honoured up to 4 s, otherwise no retry;
  - calls: 4 attempts inside 3 s / 7 s budgets; voice notes: 0188's 2;
  - the slot is held per attempt only.
- **A-2 (S8B-04 §9.3):** OVERLOADED (429) no longer counts toward the breaker.
- **A-3 (S8B-05 live-call protocol):** the ACTIVE STATE carries `endsAt` at activation and at resume, sent after the lease
  renewal. The phone reads `endsAt` from any STATE. The field already existed; this changes when it is filled.
- **A-4 (S8B-06 call engine behaviour):** the phone stops a reply the server has closed (REPLY_END INTERRUPTED, a newer
  USER commit, or a newer reply's first packet after a resume), quietly. Subject to D-T91-1.
- **A-5 (S8B-06 client):** "resume" means the server began the call, not that a socket opened.
- **A-6 (S8B-05 CP4 F-01 placement):** the SPEECH recovery line may follow spoken audio when a later segment cannot be
  synthesized. Subject to D-T91-2 and the Copy Gate.
- **A-7 (S8B-04 voice notes):** a voice-note reply whose audio stops short of its text finishes WITHHELD_TAIL.
- **A-8 (PROD-OPS-01 relation):** the three live domains are added to the operational-outcome relation, exactly as emitted.

## 11. Copy Gate requirements (PROPOSED)

| ID | Item | New words or audio? |
| --- | --- | --- |
| CG-T91-1 | The approved SPEECH line (`CALL-R-01` «معلش، حصلت مشكلة في الاتصال لحظة.», `CALL-R-EN`) now also plays **after** spoken audio when the rest of the reply cannot be voiced. | No. This is a new placement of approved audio. |
| CG-T91-2 | (Proposal only, not implemented) a visible marker when a voice note's spoken reply stopped short of its text. (Calls need none: the 0192 close stores only the heard segments.) | Yes, if approved |
| CG-T91-3 | (Proposal only, not implemented) a notice for a call that never started (VOICE-13), instead of the plain end. | Yes, if approved |

VOICE-09 and VOICE-12 add no copy and no audio. VOICE-09 makes the existing LC-05 appear where it was meant to.

## 12. Device and simulator proof procedures (prepared, not requested)

### 12.1 VOICE-12 — physical Android (HONOR)
1. **Build:** a dev build of this branch on HONOR, with the local API on the developer PC. Use the synthetic recognizer
   only (`numberedCallLines`), and paid TTS only if separately authorized; otherwise the fake synthesis route.
2. **Trigger:** speech that commits without a phone barge-in, for example a second speaker near the phone at low volume
   while QANDEEL speaks, repeated 10 times.
3. **Pass:**
   - no reply plays after its REPLY_END INTERRUPTED or after the next commit;
   - each next reply starts within its normal First Audio;
   - every heard mark matches what played;
   - the `staleReplyCut` counter equals the number of server-side closes.
4. **Evidence:** screen recording, adb logcat filtered to content-free counters, and the server's heard marks.

### 12.2 VOICE-13 — iOS simulator under load
1. **Prerequisite:** repair the gate's client log collector (`getpwuid_r`), in `QAN-BL-CI-04`'s scope.
2. **Load:** load the host (CPU stress to load average ≥ 100), or delay HELLO by more than 3 s with a test hook on the
   server's silence window.
3. **Run:** start 20 calls.
4. **Pass:**
   - every call whose first socket is closed with 4008 before HELLO reconnects with `resume:false` and reaches ACTIVE
     inside the 30 s grace;
   - no call ends at about 0.6 s;
   - a refusal still ends the call.
5. **Evidence:** the client log, the server's close codes, and the Maestro flow output.

### 12.3 VOICE-09 — optional device check
On Android, with the server's accelerated clock: resume a call after T-1, then let it reach 60 minutes. Pass: LC-05 is
shown, not LCE-20. The unit tests already cover the real server order.

## 13. Paid real-provider validation proposal (proposal only; nothing run)

- **Goal:** measure, on the real Vertex route (`gemini-3.8-flash-tts`, `en-us-cruz`):
  - the 429 rate under the new pacing;
  - the recovery rate within the 3 s / 7 s budgets;
  - First Audio p50 / p95;
  - the tail-line frequency.
- **Plan:** 3 synthetic calls × 20 exchanges, with replies of 3 – 6 segments, paced like Task 8's validation, through one
  HTTPS host allowlist (`aiplatform.googleapis.com` and its OAuth token host only).
- **Guards:**
  - a cumulative attempt cap and a USD cap, enforced in a preload before any byte leaves;
  - content-free logs only;
  - no quota, IAM or billing change.
- **Estimate:** at Task 8's measured rate (USD 0.1227 for its run), a cap of **USD 0.30** is proposed. The Product
  Owner sets the cap.
- **Reports:** recovered vs. exhausted segments, requests per reply, retry amplification, breaker openings (expected 0
  for 429), and First Audio.
- Task 9's paid authorization is **not** used.

## 14. Product Owner decisions requested

| ID | Decision |
| --- | --- |
| D-T91-1 | VOICE-12's intended behaviour: the phone silently stops a reply the server has closed (implemented). The backlog's exit criterion makes this the PO's decision. |
| D-T91-2 | The tail line: play the SPEECH line after spoken audio when the rest cannot be voiced (implemented; Copy Gate CG-T91-1). |
| D-T91-3 | Retry values and budgets (A-1), including the trade-off that, in the worst case, a first segment that never recovers is told up to 3 s later than before. |
| D-T91-4 | The breaker change (A-2). |
| D-T91-5 | Segment coalescing to cut requests per reply (not implemented). |
| D-T91-6 | Optional copy: CG-T91-2 (stopped-short marker) and CG-T91-3 (never-started notice). |
| D-T91-7 | The paid validation (§13): whether to run it, and its cap. |

## 15. Backlog — progress and disposition drafts (not applied, not CLOSED)

The four owned items carry a dated progress note in the backlog (not a disposition). The drafts below are for the
closing change after integration:

| ID | Draft disposition | What remains |
| --- | --- | --- |
| `QAN-BL-VOICE-09` | `VALIDATION — OPEN` → tombstone candidate | PO acceptance of A-3; the optional device check (§12.3) |
| `QAN-BL-VOICE-10` | `VALIDATION — OPEN` (stays the release-readiness blocker) | Paid validation (§13); D-T91-2..5; capacity framework confirmed before release |
| `QAN-BL-VOICE-12` | `VALIDATION — OPEN` | D-T91-1; the HONOR proof (§12.1) |
| `QAN-BL-VOICE-13` | `VALIDATION — OPEN` | The log collector repair; the iOS simulator proof under load (§12.2) |

**Residuals: candidates for admission at the closing change (BG-06 / BG-08).** None is admitted yet; each is named here
so that none survives only in this record.

| ID | Residual |
| --- | --- |
| R-1 | `VOICE_LIVE_NOTE` is absent from the operational-outcome relation (live voice-note transcript signals are dropped). |
| R-2 | Listen and voice notes still hold their admission slot through a backoff wait (calls do not). |
| R-3 | Pipelined second-segment synthesis is wasted when the first segment fails (§5.2). |
| R-4 | A voice note's visible reply text says more than was heard when its speech stopped short; see CG-T91-2. Calls are not affected (0192 stores only heard segments), so Task 8 record §16's "the visible reply stays whole" does not hold for calls. |
| R-5 | A CONNECTING call lost after the server began it ends FAILED (0189 contract). |
| R-6 | A resume that finds the call ended carries no `endsAt`. |
| R-7 | The iOS gate's client log collector (`getpwuid_r`); likely `QAN-BL-CI-04`. |

## 16. Local commits

| Commit | Content |
| --- | --- |
| `9b461ed8` | VOICE-13 |
| `bd925f0e` | VOICE-12 |
| `ec776c9e` | VOICE-09 |
| `9a97421a` | VOICE-10 |
| `05145133` | WP-E telemetry allowlist |
| `367e1928` | WP-E long synthetic call (its note on `QANDEEL_T91_REPORT_DIR` is superseded by `1b27d6fa`) |
| `1b27d6fa` | Declared contract re-anchors, provider-free specs, deny-all guard, metrics reporter |
| this change | This record, the backlog progress notes and the locators |

Nothing is pushed. The next step is the Product Owner's: decisions D-T91-1..7, then the controlled integration after
Task 9.
