# QANDEEL RECOVERY-01 Task 9.1 — `CALL-RELIABILITY-CLOSURE-01`: Implementation Record v1

**Status (post-merge, 2026-12-08):** `CLOSED / MERGED — PULL REQUEST #432 MERGED AS 2fd1dd22, WHOSE TREE EQUALS THE REVIEWED
HEAD 870e4e2c — WITH THE DOCUMENTED EXCEPTIONS EX-T91-01 … 03 (§21.10) — NOT DEPLOYED — TASK 10 NOT STARTED`.

**Status before the merge (the Product Owner's conditional merge authorization, 2026-12-08; §21.10; history):** `CLOSED — MERGE AUTHORIZED WITH DOCUMENTED
EXCEPTIONS EX-T91-01 … 03 (EVERY REMAINING CI FAILURE IS THE TEST ENVIRONMENT'S OR THE HARNESS'S; NO APP DEFECT FOUND);
QAN-BL-CI-12 ADMITTED (ITG-T9 HARNESS)`.

**Status at the closing change (Final Closure Directive, 2026-12-08; §21; history):** `CLOSED / READY FOR PO MERGE DECISION — VOICE-14 / 15 / 16, CI-11 AND
VOICE-09 TOMBSTONED ON MERGE; VOICE-10 (CAPACITY: ABOUT 12 SPEECH REQUESTS A MINUTE SERVES ONE CALL, NOT TWO), VOICE-12 AND
VOICE-13 OPEN — UNASSIGNED; QAN-BL-AI-10 ADMITTED — PAID VALIDATION COMPLETE, USD 1.721999 OF 2.00 (SAME LEDGER) — DRAFT
PULL REQUEST #432 — NOT MERGED (THE PRODUCT OWNER'S EXPLICIT AUTHORIZATION IS REQUIRED) — TASK 10 NOT STARTED`.

**v1.4 status (history):** `VOICE-14 / 15 / 16, §4 AND §5 IMPLEMENTED — PAID VALIDATION STOPPED AT §7 STEP 6 (turn-never-ended:C01#6,
AN 84 s REPLY; NO OUTPUT-INTEGRITY FAILURE) — USD 0.528733 OF 2.00 — NOT MERGED — NOT CLOSED` (§20).

**v1.3 status (history):** `LOCALLY INTEGRATED WITH MAIN c5e4dd8a / REAL-PROVIDER VALIDATION STOPPED BY §8 (INTEGRITY: QAN-BL-VOICE-14) — NOT PUSHED — NOT MERGED — NOT CLOSED` (2026-12-08; Authorization v1.3 and Addendum v1.3-A in §19; Directive v1.2 in §18; earlier rounds in §17).

This record's closing change is §21 (BG-09). Its backlog dispositions take effect from the merge of its pull request.

- **Branch:** `recovery/call-reliability-closure-01`, in the worktree `E:\t91call`, from `main` `f86d817d` (Task 8's merge).
- **Commits:** local only (§16). Not pushed; no pull request; no GitHub CI started.
- **Authority:** the Product Owner's *Parallel Local Implementation Directive v1.0* (2026-12-07), then *Directive v1.1*,
  *Addendum v1.1-A* and *TASK 9.1 — T91-X1 EVIDENCE REVIEW* (§17), all under the same limits. It authorizes local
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

Updated against Task 9's committed head `cf0ebb4b` in §17.10.

| With | Where | Nature | Handling |
| --- | --- | --- | --- |
| Task 9 (`dac04cd2`) | `apps/api/src/observability/telemetry.service.ts` | Both add entries to `OPERATIONAL_OUTCOMES` (Task 9 after `VOICE_REPLY_CHANNEL`, Task 9.1 at `VOICE_LIVE_CALL`). | `git merge-tree --write-tree dac04cd2 1b27d6fa`: **clean** (no conflict). Re-run `voice-live-call-telemetry.spec.ts` after integration. |
| Task 9 | `tests/s8b-05-live-call-contract.test.mjs` | Task 9 widens the migration window (0233). Task 9.1 re-anchors the failure-line assertion. | Different hunks; the trial merge is clean. |
| Task 9 | `apps/api/src/conversation/live-call-reply.service.ts` | Task 9 changes the call's conversation (reply intents). Task 9.1 changes only the speech side (`call-reply.ts`). `LiveCallConversation` is unchanged by 9.1. | Run the long run and `call-reply.spec.ts` after integration. |
| Task 9 | the backlog, `QANDEEL_CURRENT_STATE.md`, `QANDEEL_PROJECT_MAP.md`, `QANDEEL_PRODUCT_ROADMAP.md` | Task 9 prepends at the top and edits §2 and the end. Task 9.1 edits the owned items' entries and the Task 9.1 lines. | Placed in separate hunks; recheck with `merge-tree` at integration. |
| Task 9's migration 0233 | — | Task 9.1 has no migration. | None. |
| Task 10 | — | Not started. Nothing of Task 10 is touched. | — |

## 10. Candidate controlled amendments (none binds until accepted)

A-9 … A-14 (Directive v1.1 and the T91-X1 evidence review) are in §17.9.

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

Superseded in part by §17.7: CG-T91-2 is now row V91-01 (implemented, unapproved), CG-T91-3 is row V91-02, and
rows V91-03 and the CALL-R-01 review are added.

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

Replaced by §17.6: the USD 0.30 estimate below was too low, and the Luna stall-rate run (A) is added.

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

D-X1-1 … D-X1-3 and D-T91-6′ are added in §17.8.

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
so that none survives only in this record. R-1 … R-6 are addressed locally and R-7 is diagnosed (§17.2); each keeps
its admission-or-tombstone decision for the closing change.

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

The v1.1 commits are in §17.11.

Nothing is pushed. The next step is the Product Owner's: decisions D-T91-1..7 and §17.8, then the controlled
integration after Task 9.

## 17. Directive v1.1, Addendum v1.1-A and the T91-X1 evidence review

**Authority:** the Product Owner's *Task 9.1 Directive v1.1* with *Addendum v1.1-A*, and *TASK 9.1 — T91-X1 EVIDENCE
REVIEW* (all 2026-12-07). The same limits hold: local work only; no push, PR, merge, deployment, hosted migration or
paid provider request; Task 9's worktree, database and paid authorization untouched. Every run below used the deny-all
network guard (`scripts/t9-1/deny-network-guard.cjs`). Its refusal logs under `guard/` are empty: nothing tried to
leave 127.0.0.1.

### 17.1 T91-X1 — the live call's brain deadline and its recovery

**The evidence** (Task 9's handoff `TASK-09-VALIDATION/t91-x1-handoff/`, content-free; summarised by
`t91-x1-review/handoff-stats.cjs`). 22 live-route attempts on GPT-6 Luna through `OpenAIModelRouter.forLiveCall` in
Task 9's evaluation harness (router level, not a live call):

| | n | Result |
| --- | --- | --- |
| Completed | 20 | headers p50 336 ms; **first answer delta p50 512 / p90 931 / max 1 275 ms**; none above 2 000 ms; whole reply max 2 021 ms |
| Not completed | 2 (n 135, n 163) | headers at 325 / 331 ms, then **no delta** until the 2 000 ms first-token bound; `ModelRouterProviderError:UNKNOWN`, 1 attempt; ledger settled at its reservation (USD 0.00208 / 0.00236) |

The two failures are **stalls**, not slow replies: 1 700 ms with no text after the headers, on prompts whose other
repeat answered normally. Raising the bound (the earlier proposal: 4 000 / 7 000 ms) only lengthens the silence before
a stalled request is given up. It also leaves no time for a second request (after a 4 000 ms stall, 3 000 ms remain).
Task 8's "2 884 ms" was *time to first released text*, a single noisy sample, not the router's first delta. That
proposal is **withdrawn**.

**Reproduced on the actual router and transport** before the correction:
- The reproduction uses `OpenAIModelRouter.forLiveCall` → the accounted stream → the **real OpenAI SDK 6.49.0** → a
  **real socket** to a loopback Responses endpoint (`testing/loopback-openai-responses.server.ts`).
- **R0:** the SDK itself: an abort after the headers ends `for await` silently, with no throw and no terminal event.
- **`NC-X1R-pre-fix-reproduction`:** the three corrections reverted in place, at the 2 000 / 5 000 ms bounds. The
  handoff's sequence (headers at 329 ms, no delta) ends at 2 004 ms as **UNKNOWN**, with 1 request. A caller's
  cancellation also reads UNKNOWN.
- On the production call path (I1), the person hears **CALL-R-02** «ممكن تكمل، أنا معاك.» instead of the reply.

**The correction** (PROPOSED; candidate amendment A-9):
1. **The bounds stay** at 2 000 ms first token and 5 000 ms whole (`OPENAI_LIVE_CALL`, `CALL_CONTEXT_POLICY.latencyBudgetMs`).
2. **The authoritative abort cause is kept** even when the SDK ends the stream without throwing:
   - **router:** `abortedAttemptFailure`, from `a0f9f4b0`;
   - **ledger:** new. An attempt that came back unterminated *after the caller's own abort* settles `TIMED_OUT` or
     `CANCELLED` by the abort's noted cause, never `UNTERMINATED`. `UNTERMINATED` stays the provider's own unexplained end.
3. **A first-token stall is retried once** (`retryDecision`):
   - **What counts as a stall:** the first-token bound expired with *no answer text*. It is marked
     `ProviderFailure.firstTokenStall`.
   - **The retry is a fresh request,** inside the same 5 000 ms budget. It is taken only when a full first-token window
     (2 000 ms) remains after the pause; the pause is the SDK default, 375 – 500 ms.
   - **Never retried:** a DEADLINE, a stream that had started, an interruption, a refusal, a permanent failure or an unknown
     end.
   - **At most two attempts in all,** a transient failure included.
   - **Telemetry:** `first_token_retried` and `first_token_final` are counted apart from `timeout`, so the stall rate is
     measurable against S8B-01's 1 % rule.
4. **Both reply routers share the rule.** DeepSeek's live call (2 000 / 5 000 ms) inherits it; see D-X1-2.

**The five endings, told apart** through the real SDK and socket (`openai-live-call.transport.t91-x1.spec.ts`, 12 cases):

| Ending | Router outcome | Retried | Ledger |
| --- | --- | --- | --- |
| First-token stall (headers, no text; or no headers) | TIMEOUT (stall) | **once** | `FAILED/TIMED_OUT` |
| Deadline after partial content | WITHHELD_TAIL (released part kept) | no | `FAILED/TIMED_OUT` (output) |
| Provider refusal: HTTP 400 / an incomplete content-filter Response / the model's refusal words | PERMANENT / REFUSAL / COMPLETE (refused) | no | `FAILED` / `FAILED` / `SUCCEEDED/REFUSED` |
| Genuine unknown end (the provider closes without a terminal event; nobody aborted) | UNKNOWN | no | `FAILED/UNTERMINATED` |
| User cancellation (also during the retry pause) | INTERRUPTED | no | `FAILED/CANCELLED` |
| Reply supersession (the next committed turn closes the reply) | INTERRUPTED (the same caller signal) | no | `FAILED/CANCELLED` |

An abort ends the attempt at once. The provider's side saw the socket close 16 – 18 ms after the router's abort (R1,
R7). On the bare SDK it saw it 438 ms after (R0).

**The production live-call integration proof** (`apps/api/src/conversation/live-call-brain-transport.t91-x1.spec.ts`;
it sits beside the live call's conversation, not under `voice/`, because it composes the router with the call engine, and
the S8B-02 / S8B-05 boundary contracts keep `voice/` provider-free and environment-free). Whole calls ran on
the production turn engine and the production `LiveCallReplyService`, with the router the live call composes, over the
real SDK and socket. Real clock, production bounds.

| Case | Result |
| --- | --- |
| I1 stall before any content | The fresh request answers. COMPLETE, **no line**. First audio 3 157 ms after the commit (healthy turns: 659 / 611 ms). Each sentence synthesized once. Ledger `TIMED_OUT` then `SUCCEEDED`. |
| I2 partial content, then a stall | The released sentence is spoken once and kept (WITHHELD_TAIL at 5 016 ms). No retry, no line. Ledger `TIMED_OUT` (output). |
| I3 the fresh request stalls too | **CALL-R-03** (the TIMEOUT line, never CALL-R-02) at 4 520 ms. The next turn is answered. |
| I4 supersession while stalled | The next commit closes the stalled reply (INTERRUPTED). No retry, no line, no audio. Ledger `CANCELLED`. |
| I5 barge-in after partial content | The reply stops (INTERRUPTED). What was spoken stands. Nothing is retried or spoken twice. |

Every case checks:
- one commit per utterance;
- at most one REPLY_END per exchange, with one close each;
- one ledger row per provider attempt;
- every released sentence synthesized exactly once.

There are **no duplicate speech and no duplicate committed turns.**

**Latency and accounting impact** (`t91-x1-review/impact.cjs`):

| | Before (UNKNOWN) | Earlier proposal (4 000 / 7 000) | Corrected |
| --- | --- | --- | --- |
| A healthy reply | unchanged | unchanged | unchanged (no healthy first delta was near 2 000 ms) |
| One stall | CALL-R-02 at ~2 000 ms, no answer | CALL-R-03 at ~4 000 ms, no answer | **the answer**: first delta ~3 000 ms typical; slowest observed 3 775 ms; whole reply ≤ 4 521 ms < 5 000 |
| Two stalls | — | — | CALL-R-03 at ~4 500 ms |
| Ledger per stall | the aborted attempt at reservation (~USD 0.0022) | the same | the same, **plus one attempt**: typical USD 0.00015 (cached 0.00007); worst, a second stall at reservation, USD 0.0024 |
| Expected added cost per turn | — | — | at the observed stall rate 2 / 22 (95 % CI 1.1 – 29 %): USD 0.000014 typical, 0.00021 worst; at the CI's upper end, 0.000044 / 0.00069 |

The aborted attempt is settled at its reservation because its usage is unknown; that is the ledger's conservative
rule, not OpenAI's bill. The stall rate rests on 22 attempts, and the paid validation (§17.6, A) is what measures it.

**Tests and negative controls** (in-place revert, all restored):
- `NC-X1R-silent-abort-unknown`: 7 fail; TIMEOUT and INTERRUPTED read UNKNOWN.
- `NC-X1R-stall-not-retried`: 6 fail; the stall ends the reply.
- `NC-X1R-ledger-unterminated`: 5 fail.
- `NC-X1R-pre-fix-reproduction`: 11 fail; the person hears CALL-R-02.

The fake-clock spec `openai-live-call-deadline.t91-x1.spec.ts` was re-based on 2 000 / 5 000 with the stall retry (16
cases). It covers the mixed case: a transient failure and then a stall still make two attempts.

### 17.2 Residuals R-1 … R-7

| ID | Status | Commit | Proof |
| --- | --- | --- | --- |
| R-1 | Done: `VOICE_LIVE_NOTE` in the operational-outcome relation, exactly as emitted | `ced18427` | exact-relation spec; NC-R1 |
| R-2 | Done: Listen and voice notes give the slot back during a backoff; 0188's two attempts unchanged | `b38a8c82` | `reply-listen.service.r2.spec.ts`, 3 voice-note cases; NC-R2 ×3 |
| R-3 | Done: a segment at or past the audio's end is never retried (the in-flight attempt may finish: recorded for the cost audit) | `02798a78` | call and voice-note pre / post wait; NC-R3 ×3 |
| R-4 | Done in code: the voice reply says its audio stopped short (row **V91-01**, PROPOSED, Copy Gate) | `fec22f28` | view and state tests; NC-R4 ×3 |
| R-5 | Done: a connection lost while CONNECTING holds the call; the same phone resumes it inside 15 s; the authority ends it FAILED otherwise | `100a7fd3` | API / mobile specs; **real PostgreSQL 5 / 5** (§17.4) |
| R-6 | Done: a resume that finds a max-length end carries `endsAt` | `100a7fd3` | specs; **real PostgreSQL** (0193 read, grants) |
| R-7 | Diagnosed, not changed: `getpwuid_r` is a benign simulator warning; the collector's real symptom is zero entries from `log show --start`. The patch belongs to `QAN-BL-CI-04` | — | `r7-ios-log-collector-diagnosis.md` |

### 17.3 Addendum v1.1-A, items 1 – 3: what each budget bounds

- **Speech, per segment.** The *backoff budget* (3 000 ms for a reply's first segment, 7 000 ms later) bounds when the
  last retry may **start**: elapsed + its pause ≤ budget. It does not bound the request itself. Each request has its own
  whole bound, `segmentTimeoutMs(text)` = ⌈0.57 × ⌈chars / 10⌉ s⌉ + 2 s. Admission adds at most its 1 000 ms queue
  wait. So a segment's **maximum elapsed time** is budget + 1 000 + `segmentTimeoutMs`. For a 60-character first
  segment that is 3 000 + 1 000 + 5 420 = 9 420 ms; the success path adds nothing.
- **Cancellation.** Any wait (backoff, admission queue, retry pause) ends at the reply's abort: barge-in, supersession,
  the call ending, or a voice note cancelled. No attempt follows an abort.
- **Results.** An outcome that cannot be known (TIMEOUT, UNKNOWN, a failure after audio) is never retried. A request
  that may have been billed is never sent twice.
- **Retry-After against the budget.** A Retry-After above 4 s is not taken: no request is sent inside the provider's
  back-off. A shorter one is honoured only if it still fits the budget; otherwise the segment fails at once.
- **Concurrency and no storm.**
  - At most 4 attempts per segment.
  - At most 4 in flight per instance, with 8 queued.
  - Pauses are jittered, so retries of concurrent replies spread out.
  - A 429 never opens the breaker (A-2).
  - A *permanent* failure (401 / 403 / 404, or a 429 naming a per-day quota or disabled billing; `363898d6`, D-T91-4) is
    never retried and does count toward the breaker. A dead account stops being asked within one breaker window.
  - Proven with two concurrent calls on one admission, and on the production breaker limits (T91-X4, `e25918ef`).
- **The brain** (§17.1) is bounded by its own 5 000 ms whole budget, with at most two attempts.

### 17.4 The other v1.1 items

- **T91-X3 / R-5 and R-6 on real PostgreSQL (§10).**
  - **Cluster:** Task 9.1's own throw-away PostgreSQL 17 cluster on 127.0.0.1, migrated to 0215. Task 9's database,
    port and process were not touched.
  - **R-5:** 5 / 5. A repeated begin is the same call. A held CONNECTING call resumes on epoch 2, and epoch 1 cannot
    activate. Past the connect deadline the resume is answered ENDED FAILED. The sweeper ends a call that is never
    resumed. Another device cannot resume it.
  - **R-6:** 0193's read has the repository's columns and types, and the right grants (service_role only).
  - **Method:** one rolled-back transaction each. Scripts in `db-proof/scripts/`.
- **§9 VOICE-12 across epochs.** 9 phone-side cases across a drop and resume. They found and fixed two defects (`5cd4c157`).
- **§11 long run and T91-X4:**
  - breaker open and recovery at production limits;
  - brain TIMEOUT and UNKNOWN;
  - a barge-in during a backoff;
  - two-call fairness (`e25918ef`).
- **Addendum 5.** The quiet cut and the heard marks are §9's cases.
- **Addendum 6, startup authority.** The server's call state (0189) decides; the phone's socket does not (R-5, A-5).
- **Addendum 8, evidence precision.**
  - Every fault above is **injected** by a controlled substitute. Only §17.1's latencies of healthy replies come from
    real provider traffic (Task 9's paid run, read-only).
  - Heap use was **not measured**.

### 17.5 T91-X2 — integration with Task 9 (plan only; Task 9's parser is not changed here)

Checked against Task 9's committed head `cf0ebb4b`, after integration:
1. **The intent marker hold against call First Audio.** Task 9's release guard may hold text behind an unclosed intent
   marker (v1.2: `REPLY_INTENT_HOLD_LIMIT` 2 420). Test: a call reply opening with a marker that closes late, then never
   closes. First Audio stays inside its budget, and the held text is released or withheld, never spoken twice.
2. **The capabilities read before generation.** It runs before the router's clock starts, so it adds to First Audio
   but not to the first-token bound. Measure it in the I1 harness.
3. **The self-knowledge prompt's growth against the first token.** Re-run I1 – I5 and the handoff statistics script
   with Task 9's guidance (16 KB requests in the handoff) once integrated.
4. **Intents only on COMPLETE.** A retried stall (I1) records its intents once; a WITHHELD_TAIL (I2) records none.
5. **Telemetry.** Both tasks add to `OPERATIONAL_OUTCOMES`: Task 9 its reply-channel entries, Task 9.1
   `first_token_retried` and `first_token_final` under `MODEL_PROVIDER_ATTEMPT`. Additive; re-run the telemetry spec.

### 17.6 Paid validation proposal (replaces §13's estimate; nothing run, nothing authorized)

- **A — the Luna stall rate.**
  - **Run:** 300 live-route attempts at the production bounds, through the corrected router.
  - **Cost:** about USD 0.0024 each at reservation (worst case). **Cap USD 0.75.**
  - **What it measures:** the stall rate with its rule-of-three bound (0 stalls in 300 means < 1 %), and the retry's
    success rate.
- **B — Gemini TTS pacing (§13's goals).**
  - **Run:** 3 calls × 20 exchanges × 3 – 6 segments, which is 180 – 360 requests.
  - **Attempt cap:** 400, at about USD 0.0032 list each. **Cap USD 1.28.**
- **C — A and B together:** a shared cap of about **USD 1.00**.
- **Stop conditions:**
  - the cap is reached;
  - any 401 / 403 / quota;
  - a stall rate above 5 % in the first 100 attempts;
  - any request outside the host allowlist.
- §13's USD 0.30 was too low for B.

### 17.7 Copy Gate rows (PROPOSED; none approved)

| Row | Where | Arabic | English |
| --- | --- | --- | --- |
| V91-01 | A voice reply whose audio stopped short (R-4; implemented, unapproved) | «توقّف الصوت قبل نهاية الرد. الرد كامل مكتوب أعلاه.» | "The audio stopped before the end of the reply. The full reply is written above." |
| V91-02 | A call that could not start (VOICE-13; not implemented) | «تعذّر بدء المكالمة. يمكنك المحاولة مرة أخرى أو المتابعة كتابةً.» | "The call couldn't start. You can try again or keep going in writing." |
| V91-03 | A connection lost and not restored (not implemented; the option is to keep LCE-20) | «انقطع الاتصال ولم نتمكن من استعادته. يمكنك بدء مكالمة جديدة أو المتابعة كتابةً.» | "The connection was lost and couldn't be restored. You can start a new call or keep going in writing." |
| CALL-R-01 (review) | The SPEECH line also plays when the network is healthy and the voice provider failed | current: «معلش، حصلت مشكلة في الاتصال لحظة.»; alternative: «معلش، حصلت مشكلة عندي لحظة.» (needs new recorded audio) | — |

### 17.8 Product Owner decisions added

| ID | Decision |
| --- | --- |
| D-X1-1 | The first-token stall retry (A-9): one fresh request inside the 5 000 ms budget, bounds unchanged. It replaces the withdrawn 4 000 / 7 000 ms proposal. |
| D-X1-2 | Whether DeepSeek's live call keeps the shared rule (implemented) or the retry is limited to Luna. |
| D-X1-3 | The paid validation A / B / C (§17.6) and its caps. |
| D-T91-6′ | The Copy Gate rows V91-01 … 03 and the CALL-R-01 review (§17.7). |

### 17.9 Candidate controlled amendments added

- **A-9:** the CTKL-01 §5 rule "a TIMEOUT is never retried" gains one exception: a first-token stall (§17.1). The
  router's bounds are unchanged.
- **A-10:** an AI provider attempt that comes back unterminated after the caller's own abort is settled by the abort's
  cause (`TIMED_OUT` / `CANCELLED`), not `UNTERMINATED`.
- **A-11:** a connection lost while CONNECTING holds the call for its connect deadline (R-5; 0189 unchanged).
- **A-12:** a speech failure that names a dead account is permanent: never retried, and counted toward the breaker
  (D-T91-4).
- **A-13:** the phone never plays a closed reply's audio, and never becomes audible from a cut reply's late mark (§9).
- **A-14:** a segment at or past the audio's end is never retried (R-3). Listen and voice notes do not hold the slot
  through a backoff (R-2).

### 17.10 Overlap register against Task 9's committed head `cf0ebb4b` (directive §12; replaces §9's `dac04cd2` rows)

- **Merge check:** `git merge-tree --write-tree cf0ebb4b 21911fd9` is **clean** (no conflicts).
- **Trial merge:** `a5505a05`, a scratch worktree, local and never pushed.
  - API typecheck passes.
  - The model-router, ai-usage, live-call-reply, call-turn and observability suites pass: **43 suites, 642 / 642**.
    This includes the T91-X1 transport and live-call proofs and Task 9's own tests.
- **Root contracts:** on the earlier trial merge, the 3 files that failed under the deny-all guard pass unguarded
  (91 / 91).
- **Task 9's v1.2 work:** uncommitted in `E:\t9id`, and **not** in these checks. It is the post-merge checklist's
  first item.

| File touched by both | Nature | Handling at integration |
| --- | --- | --- |
| `openai-model-router.ts`, `deepseek-model-router.ts` | Task 9 adds `intents` to the COMPLETE result. Task 9.1 changes the failure telemetry call and keeps the abort classification. | Different hunks, both additive. A stalled attempt has no text, so it has no intents (T91-X2 item 4). |
| `live-call-reply.service.ts` | Task 9 changes the call's conversation (intents, capabilities). Task 9.1 changes only `CALL_CONTEXT_POLICY.latencyBudgetMs` and its comment (5 000, as on main). | Clean. Re-run I1 – I5 on the merge. |
| `telemetry.service.ts` | Both add to `OPERATIONAL_OUTCOMES` (Task 9: reply channel; Task 9.1: `VOICE_LIVE_*`, `first_token_*`). | Clean; the telemetry suites pass on the merge. |
| `tests/s8b-05-live-call-contract.test.mjs` | Task 9 widens the migration window (0233). Task 9.1 re-anchors the failure-line assertion. | Different hunks. |
| Backlog, `QANDEEL_CURRENT_STATE.md`, `QANDEEL_PROJECT_MAP.md`, `QANDEEL_PRODUCT_ROADMAP.md` | Each task edits its own lines. | Clean auto-merge. Re-check after Task 9's closing change. |

**Post-merge checklist** (the integration change, after Task 9 merges):
1. Re-merge with Task 9's *final* head, which includes its v1.2 working tree. Re-run T91-X2 items 1 – 5 (§17.5), in
   particular the intent-marker hold (`REPLY_INTENT_HOLD_LIMIT`) against call First Audio, and I1 – I5.
2. Run the full guarded API, mobile and root suites on the merge.
3. Run `npm run test:task-closure-governance-contract`.
4. Record the merge's SHA in this record.

### 17.11 v1.1 commits

| Commit | Content |
| --- | --- |
| `a0f9f4b0` | T91-X1, first form: the abort-cause classification (kept); the 4 000 / 7 000 bounds (withdrawn by the next T91-X1 commit) |
| `ced18427` | R-1 |
| `b38a8c82` | R-2 |
| `100a7fd3` | T91-X3 / R-5, R-6 |
| `e25918ef` | T91-X4 and §11 |
| `02798a78` | R-3 |
| `fec22f28` | R-4 |
| `5cd4c157` | §9 VOICE-12 across epochs |
| `363898d6` | D-T91-4 permanent failures |
| `21911fd9` | T91-X1 evidence review: the corrected policy, the ledger cause, the real-transport and live-call proofs (§17.1) |
| `9e5f82e6` | This record's §17, the backlog progress notes and the locators |
| `b9296f5b` | The live-call brain proof moves to `apps/api/src/conversation/`, out of `voice/`, where the S8B-05 and S8B-02 boundary contracts forbid router and network code |
| this change | §17.12, the final local verification |

### 17.12 Final local verification (directive §17)

Every run below used the deny-all network guard, except the one unguarded rerun named in the table. No provider was
reachable, and no paid request was made. Evidence is in `E:/QANDEEL_REPORTS/CALL-RELIABILITY-CLOSURE-01/final-9e5f82e6/` and `final-b9296f5b/`.

| Check | Head | Result |
| --- | --- | --- |
| API typecheck and full Jest suite (guarded) | `9e5f82e6` | 389 suites; 8 801 passed, 1 skipped, 0 failed |
| Mobile full Jest suite (guarded) | `9e5f82e6` | 375 suites; 4 620 passed, 3 skipped, 0 failed |
| The moved live-call proof, `conversation/live-call-brain-transport.t91-x1.spec.ts` | `b9296f5b` | 5 / 5 |
| Root contracts, `node --test tests/*.test.mjs` (guarded) | `b9296f5b` | 1 973 tests; 1 961 passed, 12 failed. All 12 are guard artefacts (below). |
| The 3 files behind the 12, rerun **unguarded** | `b9296f5b` | 91 / 91 |
| `npm run test:task-closure-governance-contract` | `b9296f5b` | 25 / 25 |
| Guard refusals | `b9296f5b` | 33: 22 `expo-doctor.js` fetches, 11 sockets. None is a provider; Task 9.1's code made none. |

**The 12 guarded root failures, all in 3 files:**
- `qan-inf-03` runs `expo-doctor`, which fetches.
- `s8b-01-voice-bench-harness` contains a guard self-test, "every non-loopback destination is refused", that conflicts
  with this guard.
- `forward-safety-contract` mirrors the repository and re-runs those same contracts (10 cases).

**Correction found by this verification.** At `9e5f82e6` the root run had 14 failures. The 2 extra failures were real:
the S8B-05 contract "voice/call/ stays provider-free" and the S8B-02 "CP2 boundary" contract both failed, because the
live-call proof sat under `voice/call-turn/` and imports the router and a loopback server. `b9296f5b` moved the proof
to `conversation/`, and both contracts now pass.

**Not tested locally:**
- the HONOR device proof (VOICE-12, §12.1);
- the iOS simulator proof (VOICE-13, §12.2), which needs `QAN-BL-CI-04`;
- paid validation (§17.6);
- GitHub CI, which is not started from this branch.

## 18. Directive v1.2 — parallel integration preparation and final validation (2026-12-08)

**Authority:** *TASK 9.1 — PARALLEL INTEGRATION PREPARATION & FINAL VALIDATION DIRECTIVE v1.2* (2026-12-07).

**It authorizes:**
- a local scratch integration;
- read-only inspection of Task 9;
- targeted local corrections;
- local database-backed verification;
- free local tests;
- local commits and documentation.

**It does not authorize:** push, a pull request, integration into `main`, merge, deployment, hosted migrations, paid
requests, GitHub CI, physical devices, or Task 10.

**Baselines:**
- Task 9.1 `e1b689ce`.
- Task 9's closing head `78e7be550efb915101015b7da0561697aaebfa81` (Draft PR #431). It was rechecked read-only on
  2026-12-08: the worktree is clean, and the pull request's head is unchanged.
- Task 9's branch, worktree, database (port 55561), processes and files were not touched.

Evidence is in `E:/QANDEEL_REPORTS/CALL-RELIABILITY-CLOSURE-01/v1.2/`. Every run used the deny-all network guard, except
the unguarded reruns named in §18.12. No provider was reachable, and no paid request was made.

### 18.1 Integration against `78e7be55` (directive §2)

**Scratch integration:**
- Branch `scratch/t91-int-78e7be55`, in a scratchpad worktree, local only and never pushed.
- The merge of `e1b689ce` into `78e7be55` is clean (`4c09e51b`).
- The integration-only correction is `f9481d63` (§18.2). The later Task 9.1 commits (§18.11) are merged on top.

**Shared files.** `git merge-tree --write-tree 78e7be55 <Task 9.1 head>` is clean. These 9 files are touched by both
tasks:

| File touched by both | Textual | Semantic review |
| --- | --- | --- |
| `live-call-reply.service.ts` | Clean | Task 9 adds the capabilities read, guidance and intents. Task 9.1 changes only `latencyBudgetMs` (5 000). The capabilities read runs **before** the router's clock, so it adds to First Audio, not to the first-token bound (X2-09). |
| `openai-model-router.ts`, `deepseek-model-router.ts` | Clean | Task 9's `intents` appear only on COMPLETE. Task 9.1's stall retry and abort classification produce no text, and so no intents (X2-10, X2-12). **One semantic defect at the seam, corrected (§18.2).** |
| `telemetry.service.ts` | Clean | Both add entries to `OPERATIONAL_OUTCOMES`; the additions do not collide. The telemetry suites pass on the merge. |
| `tests/s8b-05-live-call-contract.test.mjs` | Clean | Task 9 widens the migration window to 0233. Task 9.1 re-anchors the failure line. The hunks are separate. |
| Backlog, `QANDEEL_CURRENT_STATE.md`, `QANDEEL_PROJECT_MAP.md`, `QANDEEL_PRODUCT_ROADMAP.md` | Clean | Each task edits its own lines. Task 9.1's v1.2 note under `QAN-BL-CI-04` sits before Task 8's note there, because Task 9 appends at that section's end. The merge stays clean (checked). |

**Other areas the directive names:**
- **The release guard.** Task 9's `ReplyIntentStream` sits in front of `SpeechMarkupStream`; Task 9.1 does not change
  the guard. The guard's hold limit (`REPLY_INTENT_HOLD_LIMIT` 2 420) is checked against call First Audio in X2-03 and
  X2-04.
- **Action and preference markers** (X2-01 … X2-07).
- **Cancellation and supersession** (X2-11; the T91-X1 transport R7, R8).
- **Audio release and playback.** Task 8's performance hints flow unchanged through the merged adapter (X2 and the Task 8
  suites).
- **Migration 0233.** It sits on the chain after 0232 and is verified (§18.4).

### 18.2 T91-X2 on the combined production path (directive §3)

**Test file:** `apps/api/src/conversation/live-call-reply-intents.t91-x2.spec.ts`, scratch integration only. It needs
Task 9's code, so it lives on the scratch branch.

**What it runs:**
- the real `ReplyIntentsService` over a fake repository, which can delay or fail availability and recording;
- the live call's `OpenAIModelRouter.forLiveCall`;
- the real OpenAI SDK;
- a loopback provider on 127.0.0.1.

**Defect found and corrected (`f9481d63`).** A reply whose 160-token output bound fell **inside** an unclosed
`[[act:…]]` / `[[pref:…]]` marker came back incomplete. Both routers treated that as TRUNCATED, so the reply ended
WITHHELD_TAIL and its complete, valid words before the marker were not spoken.
- **The correction:** `IncrementalReleaseGuard.endsInsideIntentMarker`, used only when the stop reason is the output
  bound (OpenAI `max_output_tokens`; DeepSeek `length`). In that case the router completes the words before the marker.
  Task 9's rule 3 (an unclosed opener ends the visible reply) drops the marker itself, and the ledger keeps the true
  cause (`FAILED/INCOMPLETE`).
- **Unchanged:** a `content_filter` stop, and a bound reached in the words themselves, stay WITHHELD_TAIL.
- **Negative control `NC-X2-06`:** with the correction reverted in place, X2-06 and the DeepSeek case fail (2 failures).
- **Where it belongs:** the correction depends on Task 9's code. It becomes part of Task 9.1's official post-Task-9
  integration change (§18.11).

| Case | Requirement | Result |
| --- | --- | --- |
| X2-01 | A valid action does not interrupt the conversation | PASS. First audio is 692 ms plain and 605 ms with an action. One record. |
| X2-02 – 04 | A malformed, incomplete or late-closing marker does not unnecessarily suppress speech, and never leaks | PASS. First audio is 600 – 646 ms. No marker reaches a synthesis request, the stored (heard) text that analysis, Replay and Export read, or the phone's channel. |
| X2-05 | A marker opener inside a word | WITHHELD_TAIL. The words after it are lost, by Task 9's design (MALFORMED). No record. The next turn is COMPLETE. **Reported, not changed** (Task 9's parser). |
| X2-06 | The output bound falls inside a marker | PASS after `f9481d63`: COMPLETE, both sentences heard, the cut action rejected, and the ledger shows `FAILED/INCOMPLETE`. |
| X2-07 | A failed action does not block the next turn | PASS. The next turn's first audio is 613 ms. |
| X2-08 | A slow preference or action record does not stall the call | PASS. A 2 s record delay moves only the reply's **end** (+2 033 ms). Speech is not delayed, and the next turn is unaffected. |
| X2-09 | A slow, then failing, capability read | PASS. A 1 500 ms read gives first audio at 2 184 ms. A failed read never fails the reply. With the read failed, a gated action (introductions) is never prepared, and the speech stays whole. **Risk:** the read is bounded only by the data API's 5 s timeout (PROPOSED option P-X2-1, §18.7). |
| X2-10 | A first-token stall, then an action | PASS. First audio is 3 167 ms. Exactly one record (no duplicate from the retry). |
| X2-11 | Barge-in after the reply was generated with an action | PASS. The reply is INTERRUPTED and no audio follows the barge-in. The record exists, but 0233's `reply_delivered_v1` answers UNAVAILABLE for an INTERRUPTED reply, so the action cannot be opened (§18.4). |
| X2-12 | Partial text, then a stall | PASS. WITHHELD_TAIL at 5 013 ms. No record. |
| — | A valid delivered action survives a reconnect | PASS by composition. 0233's gate reads the stored delivery state, not the connection (0233 verifier, §18.4). The closure proof's X3 / X4 keep a resumed call's replies whole. |
| — | Replay grounding and `said` | PASS. Task 9's R3a `said` range grounding is unchanged by the merge (Task 9's suites pass on the merge). Speech receives only the visible text, so `said` and heard text cannot diverge through a marker. |
| — | Task 8's vocal performance | PASS. The Task 8 suites pass on the merge, and X2-01 asserts that the delivery hint still directs the first piece, with and without an action. |

**Latency:**
- No model call and no buffering are added: a marker is held only by Task 9's existing guard.
- First released text equals first audio in every X2 case: 595 – 692 ms on the healthy path.
- Streaming continuity is unchanged.
- Completion is delayed only by an awaited intent record (X2-08).
- Cancellation stays immediate (X2-11).

### 18.3 R-7 — the iOS gate's log collector (`99062d52`, under `QAN-BL-CI-04`; directive §4)

**The correction** (the smallest one, with no change to the app's behaviour):
- `scripts/ios-targeted-gate/run-live-call-gate.sh` reads the app's own process with `log show --style compact --info
  --last <n>m`. It writes `app-log.status` (exit code, entries and window) and a SpringBoard canary. An empty log is now
  distinguishable from a silent app, and from a collector failure.
- The proof server (`s8b-06-cp3-device-proof-server.ts`) records:
  - every connection close (`connection-shut`: code, reason, phase, epoch);
  - every lifecycle signal (`call-signal` / `clock-signal`);
  - the app's own call trace (`POST /proof/call/trace`).
- The trace endpoint accepts only:
  - a sequence number;
  - a time;
  - `stopped` YES / NO;
  - a stage and a notice matching `^[A-Z_]{1,32}$`.

  It carries no conversation text.
- The app side is `apps/mobile/src/voice-call/__validation__/s806cp3-call-trace.ts`, mounted only by the proof root.
  - It posts each change of the call owner in order.
  - It drops a failed post.
  - It never blocks the call.

**The states the evidence now tells apart:**

| State | How |
| --- | --- |
| Failure before HELLO | `connection-shut` with phase CONNECTING and no ACTIVE in the trace |
| Failure after server creation | the begin signal, then `connection-shut` |
| CONNECTING interruption | `call-signal suspend connecting_held` |
| ACTIVE interruption | `suspend success` |
| Reconnect / resume | the trace shows RECONNECTING, then ACTIVE; `resume` signal; new epoch |
| Refusal | `refused_expected`; the stage reaches IDLE with a notice |
| Fencing | 4003 close with the old epoch |
| Intentional termination | the trace's `stopped: NO` plus the end signal |
| Terminal reason | the notice and the close code |

**Contract.** `tests/intel-live-01-ios-targeted-gate-contract.test.mjs` re-anchors the collector and adds seven plants:
- a client log without INFO;
- a warning mixed into the log;
- lifecycle signals dropped;
- closes not recorded;
- the trace dropped;
- the trace off loopback;
- the trace accepting free text.

Result: 7 / 7, and the trace's mobile test 3 / 3. **No assertion was weakened, and no CI was run.** The procedure under
load is §18.10.

### 18.4 Database lifecycle and migration (directive §5, §6)

**The cluster.** A process-owned, disposable PostgreSQL 17 cluster on a free loopback port. It is not Task 9's. The
combined candidate's whole chain 0001 – 0233 was applied, with 0216 through the local-only shim (pgvector is absent
locally; CI is authoritative for 0216). Harness: `db-proof-v12.sh`. Guard refusals: 0.

| Check | Result |
| --- | --- |
| Verifiers 0188 – 0193, 0195, 0196, 0201 – 0210, 0232, **0233** | 20 / 20 PASS |
| R-5 probe (held CONNECTING, resume, deadline, sweeper, other device) | 5 / 5 PASS |
| R-6 probe (0193 finished-call read: signature, columns, service_role only) | PASS |
| S8B-05 live-call proof P1 – P8 (resume, grace, fencing, lease, writer fence) | PASS |
| S8B-05 CP2 spoken-turn proof S1 – S10 (five delivery cases, heard = recorded, one ledger row per attempt, minute 1 recalled at minute 55) | PASS |
| S8B-05 CP4 closure proof X1 – X10 (barge-in, drain across a drop, cross-instance resume, 60-minute end, one order and Export, recovery line on the QANDEEL track, erasure) | PASS |
| S8B-05 CP3 live-analysis proof (analysis order, one worker per session, no duplicate batch, Safety recovery across a real process restart) | PASS, 48 checks (rerun on a fresh cluster, below) |

The first live-analysis run stopped at its R4 child process. The deny-all guard scrubs `DATABASE_URL` in every process,
and the harness's preload had removed the loopback URL it passes on. That is a harness defect, not a product failure:
every scenario before R4 passed. The preload now keeps the loopback URL for child processes. On a fresh cluster with the same chain, the rerun passed all 48 checks, R4's four
included (`db-proof-live-analysis/`).

**Directive §5 requirements:**

| Requirement | Evidence | Kind |
| --- | --- | --- |
| USER / QANDEEL exchange integrity | S2, X7 (one order, every turn once), 0233 verifier | Automated |
| Audio track ordering, heard marks | S5, X1, X6 (heard = recorded; QANDEEL packets stored = confirmed) | Automated |
| No duplicate turns or speech | X3, X4, X5, P7 | Automated |
| Partial persistence | S2 (INTERRUPTED, WITHHELD_TAIL), X6 | Automated |
| Recovery-audio attribution | X8: the line is on the QANDEEL track, the reply FAILED with heard 0 | Automated |
| Recording across reconnect | P2, P5 (a RECONNECTION gap; the track stays contiguous), X3 | Automated |
| Analysis continuity | the live-analysis proof: 48 checks, including R4 across a real process restart | Automated |
| Replay availability and sync | verifiers 0201 – 0210 (Replay schema and reads) | Automated, schema level. **NOT TESTED** on a device. |
| Export integrity | X7 (export of the call's order) | Automated. **NOT TESTED** on a device. |

The recovery line's attribution lives in the QANDEEL track and in telemetry (`CALL-R-01` … `03`). No database column
names the line, and none is added.

**R-5, the durable mechanism (directive §6):**
- **What is involved.** Application code only, in `apps/api/src/voice/call/live-call.connection.ts` (`lose()`):
  1. A connection lost while CONNECTING no longer calls `server_suspend_call_v1`. 0189's suspend ends a never-ACTIVE
     call FAILED. The connection signals `suspend connecting_held` and leaves the call CONNECTING.
  2. The same phone resumes it through `server_resume_call_v1`. 0189 keeps a CONNECTING call CONNECTING on a new epoch,
     so the old connection is fenced. The repeated `server_begin_call_v1` is idempotent (R5-DB-1).
  3. A phone that never returns is ended FAILED at the connect deadline by `server_sweep_calls_v1`, by a resume, or by
     the person's next begin (R5-DB-3, -4).
- **R-6** uses 0193's `server_read_session_finished_calls_v1` unchanged.
- **Merged migrations modified:** none. The only `database/` file Task 9.1 touches is the proof script
  `prove-0187-listen-fake-vertex.mjs`; one line follows the retry policy's shortest wait. 0189 is byte-identical to `main`.
- **Fresh versus already-migrated database:** identical behaviour. The change is application code over unchanged
  functions, so a fresh chain and an already-migrated database expose the same functions. The probes ran on a fresh
  chain; production's functions are the same.
- **A new migration:** not needed. None is proposed. 0234 stays free.

### 18.5 Recording, analysis, Replay and Export (directive §5)

- **Automated:** §18.4's table.
- **Device evidence:** none in v1.2 (not authorized). §18.10 combines the device checks into one HONOR session and one
  iOS simulator session.

### 18.6 Reliability, latency and resources (directive §7)

**Luna (the live call's brain).** No behaviour change: 2 000 ms to the first token, 5 000 ms whole, and one retry of a
first-token stall. Through the real SDK and socket (`openai-live-call.transport.t91-x1.spec.ts`, 14 / 14):

| Case | Outcome |
| --- | --- |
| Stall (headers, no token) | Retried once at 2 000 ms. Answered inside 5 000 ms (R1); TIMEOUT at ~4 500 ms if both attempts stall (R2, R3). |
| Healthy slow first token (1 900 ms) | COMPLETE, no retry (R9). |
| Healthy slow reply, finishing at ~4 700 ms | COMPLETE, streamed sentence by sentence (R10, new). |
| Healthy longer reply, still streaming at 5 000 ms | **Limitation:** cut at 5 000 ms. What was released stands (WITHHELD_TAIL, ledger `TIMED_OUT/output`); no retry (R11, new). |
| Partial, then interruption | WITHHELD_TAIL at 5 000 ms, never retried (R4). |
| Cancellation | INTERRUPTED at once, socket closed (R7, R8). |
| Supersession | The same caller signal (the conversation proof). |
| Refusal | PERMANENT / REFUSAL never retried; the model's own refusal words are its answer (R5, R5′). |

**Limitations:**
- A healthy reply longer than 5 000 ms is cut (R11). The 160-token bound makes this rare. The real-traffic p90 of the
  first delta is 931 ms.
- A stall after the first token is not retried.
- The retry is **not** extended to DeepSeek. D-X1-2 stays open, and there is no provider-specific evidence.

**Gemini TTS: the measured elapsed recovery.** `call-speech-recovery-elapsed.t91-v12.spec.ts` (`51f77483`), 7 / 7. It
runs the real `VertexSpeechAdapter` against a loopback fake, with the production admission, bounds and pauses. The times
are from the reply's text to the first packet or to the recovery line:

| Case | Requests | First packet / line |
| --- | --- | --- |
| G0 healthy | 2 | first packet 55 ms |
| G1 fast 503s, longest pauses | 4 | line 1 059 ms; next reply COMPLETE |
| G1 fast 503s, shortest pauses | 6 | line 1 570 ms. The 5th 503 opens the breaker, so the next reply says the line at once with **0** requests (no stranded call). |
| G2 429 with Retry-After 2 s | 3 | spoken at 2 041 ms |
| G3 hung provider (no first byte) | 2 | line 2 015 ms (FIRST_BYTE_TIMEOUT, not retried) |
| G4 admission full for 6 s | 0 | line 2 876 – 3 953 ms (two runs) |
| G5 a later segment lost | 2 | first sentence 17 ms, line 2 028 ms |
| G6 audio starts, then outruns its bound | 2 | first packet 926 ms; line at 4 290 ms = `segmentTimeoutMs` (4 280) + 10; WITHHELD_TAIL |

**Conclusion.** The theoretical 9.42 s (§17.3) is not reached by any injected case, because TIMEOUT and
FIRST_BYTE_TIMEOUT are never retried.
- **The measured worst case:** audio that starts and then stalls, which ends at the segment's own whole bound (G6).
- **The longest silence before the line:** ~4 s (G4, G6).
- Prolonged recovery never leaves the person in silence indefinitely, and never strands the call: the next reply is
  answered in every case.

**Resources:**
- Abort → socket close: 8 – 47 ms through the router (R1, R7), and 422 – 441 ms for the bare SDK (R0).
- The admission never exceeded 4 running / 8 queued.
- Heap was **not measured**.

### 18.7 Consolidated decision package (directive §8)

**Numbering reconciled:**
- D-T91-1 … 7 (§14) stand.
- D-T91-6 is superseded by D-T91-6′.
- D-T91-7 (§13's paid validation) is superseded by D-X1-3, which this section consolidates as D-V12-1.
- The amendments A-1 … A-14 are unchanged.

| ID | Decision requested | Recommendation |
| --- | --- | --- |
| D-T91-1 | VOICE-12: the phone silently stops a reply the server closed (A-4, A-13) | Accept |
| D-T91-2 | The tail line after spoken audio (A-6, CG-T91-1) | Accept |
| D-T91-3 | Speech retry values and budgets (A-1); measured worst line ~4 s (§18.6) | Accept |
| D-T91-4 | 429 outside the breaker; dead-account failures permanent (A-2, A-12) | Accept |
| D-T91-5 | Segment coalescing | Defer (not implemented) |
| D-T91-6′ | Copy Gate rows V91-01 … 03 and CALL-R-01 (§18.8) | PO wording decision |
| D-X1-1 | The Luna first-token stall retry (A-9) | Accept |
| D-X1-2 | DeepSeek keeps the shared retry, or the retry is limited to Luna | Limit to Luna until DeepSeek evidence exists (needs a one-line change; not made) |
| D-V12-1 (was D-T91-7 / D-X1-3) | The consolidated paid plan (§18.9) and its one hard cap | PO decision |
| D-V12-2 (new) | P-X2-1: bound the capability read on the live call (e.g. 800 ms, then proceed without gated actions) | PO decision; not implemented |
| D-V12-3 (new) | Whether X2-05 (an in-word opener withholds the rest) is acceptable Task 9 behaviour on calls | Task 9's owner; not changed here |

**Candidate amendments:** A-1 … A-14 as listed in §10 and §17.9. v1.2 adds no amendment. The integration correction
(§18.2) is inside Task 9's own contract: rule 3 already drops an unclosed marker.

### 18.8 Copy Gate wording (PROPOSED; none approved; no new audio recorded)

| Row | Arabic | English |
| --- | --- | --- |
| V91-01 (visible; implemented, unapproved) | «توقّف الصوت قبل نهاية الرد. الرد كامل مكتوب أعلاه.» | "The audio stopped before the end of the reply. The full reply is written above." |
| V91-02 (visible; not implemented) | «تعذّر بدء المكالمة. يمكنك المحاولة مرة أخرى أو المتابعة كتابةً.» | "The call couldn't start. You can try again or keep going in writing." |
| V91-03 (visible; not implemented; the alternative is to keep LCE-20) | «انقطع الاتصال ولم نتمكن من استعادته. يمكنك بدء مكالمة جديدة أو المتابعة كتابةً.» | "The connection was lost and couldn't be restored. You can start a new call or keep going in writing." |
| CALL-R-01 (spoken; review) | current: «معلش، حصلت مشكلة في الاتصال لحظة.» → proposed: «معلش، حصلت مشكلة عندي لحظة.» | proposed English line: "Sorry, something went wrong on my side for a moment." (English calls today say CALL-R-EN, F-01's "The spoken reply couldn't be completed. Writing is available.") |

- The proposed CALL-R-01 does not blame the person's connection. It is also true when the voice provider failed on a
  healthy network.
- V91-03 names the connection only where the connection was in fact lost.
- Adopting either spoken line needs newly recorded audio, which needs separate authorization. None was recorded.

### 18.9 Consolidated paid plan (PROPOSED; nothing run; supersedes §17.6)

**What C was.** §17.6's C was an **alternative** packaging of A and B, not an additional run. A and B overlap in nothing:
A exercises the brain, and B exercises speech. C's USD 1.00 shared cap was below A's and B's worst cases together
(USD 2.00), so it could have stopped B part-way. C is withdrawn. The plan is one session in two phases under one hard cap.

| | Phase A — Luna stall rate | Phase B — Gemini TTS pacing |
| --- | --- | --- |
| Count | 300 live-route attempts, production bounds | 3 calls × 20 exchanges, 3 – 6 segments (180 – 360 requests); attempt cap 400 |
| Pacing | One at a time, ≥ 3 s apart, in three blocks of 100 with a check after each (~20 min) | One call at a time, one exchange every ~8 s, production segment concurrency 2 (~8 min) |
| Expected cost | ≈ USD 0.05 (300 × ~USD 0.00015 typical, plus stalled attempts) | ≈ USD 0.30 (60 replies × ~USD 0.0046, Task 8's measured per-reply speech, plus retries) |
| Worst cost | USD 0.72 (300 × USD 0.0024 at reservation) | USD 1.28 (400 × USD 0.0032 list) |
| Subcap | USD 0.75 | USD 1.25 |

**Hard cap: USD 2.00 for the whole session**, enforced in a preload before any byte leaves. Expected total ≈ USD 0.35.

**Stop conditions:**
- the hard cap or a phase subcap is reached;
- any 401 / 403 / quota / billing error;
- any request outside the host allowlist;
- any breaker opening in B;
- more than 5 stalls in A's first 100 (a review point, not an assumed rate).

**The 2 / 22 sample.** The earlier observation (2 stalls in 22; 95 % CI 1.1 – 29 %) is **not** used as a rate. 300
attempts make either outcome informative:
- zero stalls bounds the rate below 1 %;
- a rate near 9 % would be measured to roughly ± 3 %.

**Also:** Task 9's paid authorization is not used. No execution is requested here.

### 18.10 Device and iOS procedures (prepared; not run; the phone is not requested)

**Session 1 — HONOR, one sitting** (dev build of the integrated candidate; synthetic recognizer; fake synthesis unless
paid TTS is separately authorized; every tap guarded against heads-up notifications):
1. **VOICE-12** (§12.1): 10 commits without a phone barge-in. No closed reply plays, and `staleReplyCut` equals the
   server-side closes.
2. **Cross-epoch cancellation:** drop Wi-Fi mid-reply, resume, then commit. The old epoch's audio never plays (A-13).
3. **Recording and heard marks:** after steps 1 – 2, the QANDEEL track equals the confirmed packets, and Replay shows the
   heard text only.
4. **Action markers:** ask QANDEEL to open My World and to change a preference.
   - The words are spoken whole.
   - No marker text is shown, spoken or replayed.
   - The action is offered only after a COMPLETE reply. Repeat with a barge-in: the action is not offered.
5. **Evidence:** screen recording, content-free logcat counters, the server's heard marks and the 0233 delivery read.

**Session 2 — iOS simulator under load** (CI-04's gate with R-7; GitHub simulator run only when authorized):
1. Load the host (CPU stress to load average ≥ 100), or delay HELLO by more than 3 s with the silence-window test hook.
2. Start 20 calls. The pass conditions are §12.2's, read from `app-log.status`, `connection-shut`, `call-signal` and the
   call trace (§18.3).
3. In the same run:
   - one refusal (the call ends, with the notice);
   - one intentional end (`stopped: NO`);
   - one ACTIVE drop and resume.

### 18.11 Commits and the post-Task-9 integration plan (directive §11)

**v1.2 commits on `recovery/call-reliability-closure-01`:**

| Commit | Content |
| --- | --- |
| `99062d52` | R-7 (§18.3) |
| `51f77483` | The measured Gemini elapsed recovery, G0 – G6, and the fake server's `reset()` |
| `4afecbd3` | Luna R10 / R11 (healthy slow, healthy long) |
| `e31883b6` | §18, the backlog progress notes (VOICE-10, VOICE-13, CI-04) and the locators |
| this change | §18.12, the final verification of the stable candidate |

**Scratch integration commits (local only):**
- `4c09e51b`: the merge.
- `f9481d63`: the T91-X2 spec, plus the output-bound-inside-a-marker correction.
- Then the merge of the commits above.

**Plan after Task 9 merges (no CI churn):**
1. Merge Task 9.1's head into the new `main`, and carry `f9481d63`'s correction and spec into that same change.
2. Compare the tree with the scratch candidate's tree. If they are equal, the verification in §18.12 stands. If they are
   not, rerun the full suites on the new tree before any push.
3. Run the governance contract.
4. Push once. Read CI once. Rerun nothing without approval.

### 18.12 Final local verification on the stable candidate

**Candidate:**
- Scratch integration `240d468af42f5bd5c139c9fe24896015603baa25`, tree `1e512ba1ec0e63efbf0a890ebc3df0409d16b65c`.
- It is Task 9's `78e7be55`, plus Task 9.1 through `e31883b6`, plus the seam correction `f9481d63`.
- The tree was clean before and after the run, and was not edited while it ran.
- Evidence: `E:/QANDEEL_REPORTS/CALL-RELIABILITY-CLOSURE-01/v1.2/final-240d468a/`.
- Every run used the deny-all guard, except the named unguarded rerun.

| Check | Result |
| --- | --- |
| API typecheck | PASS |
| Mobile typecheck | PASS |
| T91-X2 (§18.2) | 12 / 12. First audio 590 – 696 ms on the healthy path. X2-08's end delay is +2 049 ms, with speech not delayed. X2-09's slow read gives first audio at 2 124 ms. X2-10 3 180 ms. X2-12 5 016 ms. X2-11: no packet after the barge-in. |
| API full Jest suite | 400 suites; 8 909 passed, 1 skipped, 0 failed |
| Mobile full Jest suite | 382 / 383 suites; 4 632 passed, 3 skipped. The one failing suite did not run: Jest's shared Windows transform cache raised `EPERM` on a rename between workers. Rerun alone, guarded: `surface.test.tsx` 30 / 30. Mobile therefore passes **383 / 383 suites, 4 662 tests**. |
| Root contracts, guarded | 1 974 tests; 1 962 passed, 12 failed. These are the same 12 guard artefacts in the same 3 files as §17.12: `forward-safety-contract` (10), `qan-inf-03` (expo-doctor fetches) and the `s8b-01` guard self-test. |
| The 3 files, unguarded | 91 / 91 |
| `npm run test:task-closure-governance-contract` | 25 / 25 |
| Guard refusals | 33: 22 `expo-doctor.js` fetches and 11 sockets. No provider host. |
| Gemini elapsed recovery, Luna transport (§18.6) | 7 / 7 and 14 / 14, on Task 9.1's branch (unchanged by the merge) |
| Full-chain database proofs (§18.4) | All PASS; guard refusals 0 |

**Not tested locally:**
- GitHub CI (not authorized);
- the HONOR and iOS simulator sessions (§18.10);
- paid validation (§18.9);
- pgvector's real 0216 (the local shim is used; CI is authoritative).

## 19. Authorization v1.3 (real-provider validation) and Addendum v1.3-A (integration with the new main), 2026-12-08

**Authority.**
- The Product Owner's *Task 9.1 — Real Provider Validation Authorization v1.3* (2026-12-08): controlled paid validation
  on the isolated combined candidate, at most USD 2.00 cumulative (phase A, Luna: 300 attempts, USD 0.75; phase B, Gemini
  and the combined path: USD 1.25), with §8's stop conditions.
- *Addendum v1.3-A* (2026-12-08): Task 9 merged via PR #431 as `c5e4dd8a`. It authorizes the official local integration
  with that main, the targeted ITG-09 checker correction (`QAN-BL-CI-11`, assigned to this task), a bounded
  investigation of the `4005 OVERLOADED` loss, local verification, this documentation reconciliation, and the
  preparation (not the execution) of the combined iOS verification.
- **Not authorized and not done:** a push, a pull request, GitHub CI, a physical device, a merge or a deployment, any
  spend beyond USD 2.00, a change to the production model limits or retry policy, and Task 10.

Evidence: `E:\QANDEEL_REPORTS\CALL-RELIABILITY-CLOSURE-01\v1.3\` (`paid\paid-ledger.json` is the one ledger;
`paid\paid-analysis.json` is the analysis; `capability-read\`; `sim\`). Synthetic conversations only.

### 19.1 Official local integration with main `c5e4dd8a` (Addendum §5)

- `9ef9521f` merges `c5e4dd8a` (tree `bf615029`, identical to Task 9's reviewed `78e7be55`) into this branch. There
  were no conflicts.
- `abe326b6` carries the seam correction `f9481d63` (T91-X2).
- **The tree of `abe326b6` equals the verified scratch candidate `ba9526a4`, file for file** (`git rev-parse` of both
  trees). `ba9526a4` is `240d468a` (§18.12) plus §18.12's text. The executable trees `apps/` (`cbc4ed0f`) and
  `database/` (`7b94d667`) are those §18.12 verified and v1.3 measured. **§18.12's evidence is therefore reused, not
  repeated.**
- Then: `55f0e1b6` (ITG-09, §19.6), `19aa7f00` (the operator harness, `scripts/t9-1/paid/`, never a CI step) and this
  documentation change.
- **Rerun because affected:** the attention contract suites (21 / 21) and the gate contract (8 / 8, the new test failing
  without the change), and `npm run test:task-closure-governance-contract` (§19.12). Nothing else changed.

### 19.2 The paid ledger, and the stop

| | Phase A (Luna) | Phase B (Gemini + combined) | Total |
| --- | --- | --- | --- |
| Settled (USD) | 0.035719 of 0.75 | 0.269579 of 1.25 | **0.305297 of 2.00** |
| Attempts | Luna 273 of 300 | Luna 37 of 150; speech 92 of 400 | 402 |
| Halted | no | **yes, at attempt 402** | |

- Every request was reserved before it was sent; unknown usage (aborts) is settled at the reservation. Token refreshes:
  2 (free, counted). Guard refusals during the paid runs: 0. The self-test refused 21 / 21 forbidden destinations.
- **§8's integrity stop fired** in phase B, on C05 turn 4: internal markup reached a speech request and was heard
  (§19.4). The guard halted phase B in the ledger. **The stop is treated as a stop of all paid execution;** the ledger
  was not reset and no cap was raised.
- **NOT RUN because of the stop:** C03 and C04 of the combined run (the concurrent pair, so fairness between two calls is
  NOT TESTED on the real provider), the recovery-line recordings (§19.11), and the Replay `said` real-model check
  (§19.8).

### 19.3 Phase A — Luna on the live-call route; the 2 s, 5 s and 160-token bounds (v1.3 §3, §4)

**Run.** The production router (`OpenAIModelRouter.forLiveCall` over `liveCallFetch()`), production guidance, the real
release guard and the real reply-intent path, over 10 synthetic Egyptian Arabic calls (C01 – C10, 12 lines each: ordinary,
explanation, capability, preference, longer answer, barge-in and supersession lines), speech recognised by the real
endpointing, synthesis faked. 120 turns, 121 attempts.

| Measure (ms) | p50 | p90 | p95 | max |
| --- | ---: | ---: | ---: | ---: |
| Headers | 294 | 494 | 741 | 1 065 |
| First answer text | 455 | 660 | 787 | 1 289 |
| Complete | 1 116 | — | 1 792 | 1 930 |
| Commit → first release | 795 | — | 1 298 | 1 827 |

- Outcomes: COMPLETE 109, WITHHELD_TAIL 10, FAILED 1 (C01#1: both attempts stalled at 2 012 ms with no headers, the
  process's first request; the recovery line played). Barge-in 8 applied, 2 ignored, 0 packets after. Context ready
  ≤ 18 ms. Heard text was always a prefix of the released text.
- **Diagnostics (152 replays of the same bodies):** T (no first-token deadline, 50): first text p95 710, max 956 ms.
  L (480 tokens, 70). C (capability block removed, 20): input 4 636 → 2 295 tokens, first text unchanged within 14 ms.
  K (a cold connection per request, 12): first text p50 602, max 973 ms.
- **Capability read** (0233 `read_my_qandeel_capability_availability_v1`, real PostgreSQL 17, every gate open, 300
  calls each): typical person p50 1.15 / p95 1.34 / max 2.55 ms; heavy (60 topics) p95 2.57 ms. The data API hop is
  not measurable locally.

**The bounds (all PROPOSED; nothing changed; Addendum §8):**
- **2 s to the first answer text: keep.** Warm p95 0.79 s; cold p95 below 1 s. The only two stalls in 273 attempts were
  the process's very first request. PROPOSED: open the live-call connection to the provider when the call starts.
- **5 s whole: keep.** Never reached at 160 tokens.
- **160 tokens: change (PO decision).** 13 of 273 replies reached it. Sentence-boundary truncation kept them
  grammatical, but **the person's meaning was lost in 8** (a plan cut after two steps, an example, a conclusion, a third
  item missing). At 480 tokens, 9 of the 12 "longer answer" requests exceed 160 and the other 58 turns never do (max
  153); 272 tokens complete in about 2.8 s and 388 in 3.3 s. PROPOSED: about 320 tokens inside the unchanged 5 s, or 400
  with 6 s. Also: a prepared-action line competes with the spoken budget (four `PUBLIC_DRAFT` markers were cut, the
  promise spoken and nothing prepared). Admitted as `QAN-BL-VOICE-15`.
- **The one-for-one delay of a slow capability read** (T91-X2 X2-09: a 1.5 s read gave first audio at 2 124 ms): the
  read is on the reply's path and is bounded only by the data API's 5 s timeout. Its own cost is about 1 – 3 ms (above),
  so the delay appears only when the data API is slow or failing. PROPOSED (option P-X2-1; nothing changed): bound the
  read at a few hundred milliseconds and, past it, reply that turn with the capabilities UNREAD (the existing
  unknown-state rendering), never without capability awareness by design.

### 19.4 Integrity: the provider's internal-channel text reaches speech (Addendum §3; `QAN-BL-VOICE-14`)

Two captured replies, each replayed offline through the production release guard and both parsers
(`scripts/t9-1/paid/t91-final-repro.ts`; identical output at delta sizes 1, 4 and 16):

| | C04#7 (phase A) | C05#4 (phase B, the stop) |
| --- | --- | --- |
| Provider output | `\|final` twice, then the reply repeated; "final" is not in the prompt | after a valid `[[act:SHARED_WORLD_INVITE …]]`: `[[/assistant]] (analysis: Wait action line prescribed, …)`, then a second `[[speech:` |
| Intent parser | removed the marker; left `\|final` as text | removed the marker; left the rest as text |
| Release guard | released `…يوافقوا.\|final` (no existing check covers a pipe-delimited token) | released `[[/assistant]] (analysis: …` as a sentence |
| Rendering | would be spoken; not heard here (barge-in) | **synthesized and heard** |
| End | `WITHHELD_TAIL`, `MARKUP_MALFORMED` | `WITHHELD_TAIL`, `MARKUP_MALFORMED`, intents null: the promised Shared World was never prepared |

- **PROPOSED correction (not implemented; no keyword rule):** treat an unrecognised `[[…]]` token, a closing role token
  and a pipe-delimited channel token structurally, as internal markup, and release only up to it. Separately, a
  validated action line should not be discarded by a malformed tail after it (`QAN-BL-VOICE-15`).
- Other Task 9 findings in the texts: C08#10's draft was rejected because it held placeholder brackets; C08#9 promised a
  draft without a marker.

### 19.5 Phase B — Gemini TTS Cruz through the real route, and the combined path in Egyptian Arabic (v1.3 §5, §6)

C01, C02 and C05 ran (36 turns) before the stop. Real Luna, then real Gemini TTS (`en-us-cruz`) through
`VertexSpeechAdapter` over `liveCallFetch()`, the production admission guard and breaker, with real-time playout.

| Measure (ms) | p50 | p90 | p95 | max |
| --- | ---: | ---: | ---: | ---: |
| Speech: first audio byte | 646 | 808 | 920 | 1 823 |
| Speech: complete | 1 937 | 2 612 | 2 851 | 3 441 |
| Commit → first audio | 1 523 | 2 817 | 3 672 | 4 476 |
| End of speech → first audio | 2 354 | 3 655 | 4 496 | 5 291 |

| v1.3 item | Result |
| --- | --- |
| First Audio on the real route | Real-provider PASS (36 turns; 0 underrun) |
| Overload (429), Retry-After | NOT TESTED on the real provider: 0 of 92 requests answered 429 and none carried Retry-After; no deliberate overload was authorized. Local fault-injection PASS (§17, §18.6) |
| Permanent failures | NOT TESTED on the real provider (none occurred); local fault-injection PASS |
| Breaker | never opened (0 errors) |
| Admission release, cancellation | Real-provider PASS: 2 speech requests cancelled by barge-in, settled, the admission released; 4 barge-ins applied, 0 packets after |
| A first-token stall | Real-provider PASS: one stall retried within the reply and recovered (COMPLETE) |
| Partial-audio recovery, continuation | NOT TESTED on the real provider (no mid-stream failure occurred); local fault-injection PASS |
| Fairness between two calls | NOT RUN (C03 ∥ C04, stopped by §8) |
| Combined path, Egyptian Arabic | PARTIAL: 35 of 36 turns clean; C05#4 failed integrity (§19.4) |

The first-byte bound of speech (2 000 ms) held, but its maximum was 1 823 ms: **keep, and watch the margin** (PROPOSED).

### 19.6 ITG-09's checker (`QAN-BL-CI-11`, Addendum item C)

`55f0e1b6` makes the `cleanup` check exact: a removal is also the database's own when the lane SENT, no later than the
phone applied it, a frame at exactly the removal's seq that leaves nothing open (a STATE with 0 entries, or an EVENT
WITHDRAW / EXPIRED). The latest-event and end rules are unchanged.

| Evidence | Before | After |
| --- | --- | --- |
| `78e7be55` run 47917666161 (artifact `40d57e1b`) | NOT MET | MET (seq 6, STATE 0 entries, epoch 4, 6 ms before applied) |
| `a4f6a96e` (`1fddff30`) and three earlier ITG-09 artifacts | MET | MET |
| 7 planted negatives (no frame, frame still open, tick drop, frame after drop, kept mark, withheld frame, opening frame) | NOT MET | NOT MET |
| New contract test (2 accepted shapes, 7 refusals) | fails | 8 / 8 |

Protection against an actual premature removal is kept; no assertion was weakened. The gate is not run (no CI).

### 19.7 The epoch-5 `4005 OVERLOADED` (Addendum item D; `QAN-BL-VOICE-16`)

- **The trigger:** `live-call.connection.ts` `admit()` (line 250 on that head): at most `frameBurst` (150) items may wait
  behind one database answer. Epoch 5 became ACTIVE and was closed 0.47 s later; epoch 6 the same way about 8 s later;
  165 refusals in the run.
- **Why:** on resume the phone resends up to 2 s of audio (`resendBufferMs`, about 100 frames). This leaves about 1 s of
  margin before the bound for the first database answer, which took 1.0 – 1.3 s then. The runner's 1-minute load average
  was 140 – 190.
- **Recurrence:** 4 of the 11 live-call ITG artifacts on disk show `4005`, including the passing `a4f6a96e` run.
- **Classification:** application back-pressure triggered by host pressure; simulator and host pressure are not
  separable in this evidence; not a Task 9 regression. **Not resolved**, and not resolved by ITG-09's correction. The
  remedy (counting resent frames against the resend window, or the Product Owner accepting the margin) is left to the
  owner's next step.

### 19.8 Replay `said` grounding on the real model (Addendum item A; Task 9 C-1)

- **Reconciled plan:** Task 9's closure plan (10 Replay text cases × 2) plus its live-call Replay case L1 × 2 = **22
  streams**. It uses Task 9's own runner and verdict rule unchanged (`t9-brain.ts`, `recordedPart`), on the production
  text route, under this task's ledger (`--stage=replay-said`, phase A). That is 22 of the 27 phase A Luna attempts left,
  with an expected cost of about USD 0.003 against USD 0.71 left in phase A. It covers explicit (D2, R1, R3c, L1a, L1),
  contextual (R3e, R3f, R3d) and ambiguous (R3a, R3, R3b) references.
- **Proven free:** the simulated run passed all 22 streams through the guard, the shim and the runner. The stand-in is
  not a model, so its verdicts mean nothing about quality.
- **Real model: NOT RUN.** §8's stop (§19.2) came first. It is one command on the Product Owner's word, within the
  current caps:
  `node scripts/t9-1/paid/t91-paid-launch.mjs --mode=paid --po-authorized=2026-12-08 --stage=replay-said --out=<the paid root>`.
- Phase A's own evidence (C05#11 prepared a REPLAY) is kept as context only. It is a call case, not a grounding proof.

### 19.9 The combined iOS verification (Addendum item B; prepared, NOT RUN)

One run of the existing iOS Targeted Gate (iPhone 17, iOS 26.5, Arabic) carries both tasks. Nothing is run until
authorized.

1. **Task 9's `ITG-T9`** (Task 9 record §18.5, unchanged), after ITG-03:
   - the proof server passes the real `ReplyIntentsService` over its fresh database (0233), and `POST /proof/reply-marker`
     ends the next synthetic reply with `[[act:REPLAY | part: choose]]` and one grounded `[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: …]]`;
   - `itg-t9-reply-line.yaml` checks:
     - the quiet in-call line;
     - after End: the reply line «اختيار الجزء لإعادة العرض» (choose-part);
     - the proposed preference; then «حفظ» → «حُفظ في تفضيلات التعامل:» only after the server's answer, with the row SAVED.
2. **Delivery and approval authority:** nothing is created or saved before the tap. The database is read before and after.
3. **Task 9.1's call reliability** (§18.10 session 2), in the same run:
   - a refusal with its notice;
   - an intentional end;
   - an ACTIVE drop and resume. Read `4005` (§19.7) from `connection-lose`.
   - ITG-09 with `55f0e1b6`'s checker.
4. **Results:** PASS / FAIL / NOT TESTED per case in `results.tsv`; no retry of a flake.

### 19.10 Task 9's inherited obligations — dispositions (Addendum §4, §6)

| Obligation | Disposition |
| --- | --- |
| C-1, the Replay `said` real-model check | Owned here; prepared and proven free; real model NOT RUN (§19.8) |
| C-2 / BG-10, `ITG-T9` | Owned here; prepared as the combined iOS run (§19.9); NOT RUN (not authorized) |
| `QAN-BL-CI-11` (ITG-09 checker) | Admitted and owned here; corrected locally (§19.6); open until the gate runs |
| EX-T9-01, EX-T9-04, EX-T9-05 | Preserved as recorded in Task 9's record §19 (ITG-09 FAIL and ITG-05 / 06 NOT TESTED kept; English World 7 PASS / 1 FAIL / 8 NOT TESTED kept) |
| The 51 Copy Gate rows | Preserved, accepted by the Product Owner (Task 9 record §19) |
| `4005 OVERLOADED` | Investigated (§19.7); unresolved; `QAN-BL-VOICE-16` |
| Task 9's paid ledger | Final at USD 0.094331 of 0.10; nothing was spent under it |
| `QAN-BL-INTEL-07`, INTEL-SEMANTIC-REVIEW-01 | Unchanged: an independent critical production-release blocker |
| The AI cost and compute audit | Unchanged: before customer cost calculations and pricing |

### 19.11 Recovery lines (v1.3 §7): NOT RUN

The `lines` stage (CALL-R-01 «معلش، حصلت مشكلة عندي لحظة.» and the English "Sorry, something went wrong on my side for a
moment.", 5 takes each, candidates only) is phase B and was stopped by §8. No production asset was replaced.

### 19.12 Verification, commits and what is open

- **Local verification (free):** the attention contract suites 21 / 21; the gate contract 8 / 8 (the new test fails
  without `55f0e1b6`); the real ITG-09 artifacts and the 7 negatives (§19.6); `npm run test:task-closure-governance-contract`
  on the final tree.
- **Commits (local, not pushed):** `9ef9521f`, `abe326b6`, `55f0e1b6`, `19aa7f00` and this documentation change.
- **Backlog (BG-06):** `QAN-BL-CI-11`, `QAN-BL-VOICE-14` (`HIGH`), `QAN-BL-VOICE-15` and `QAN-BL-VOICE-16` admitted,
  `DEFERRED — OWNED` by this task (154 items).
- **Product Owner decisions requested:**
  - `QAN-BL-VOICE-14`: authorize the structural release-guard correction and one bounded real-provider rerun of the
    affected stage; and decide whether it blocks the release;
  - the 160-token bound (`QAN-BL-VOICE-15`);
  - after the stop, whether to run the Replay `said` check (§19.8) and the recovery-line recordings (§19.11) within the
    remaining caps;
  - CI and the combined iOS run (§19.9);
  - the push and the pull request.

## 20. Directive v1.4 — corrective execution (2026-12-08)

**Authority.**
- The Product Owner's *Task 9.1 CALL-RELIABILITY-CLOSURE-01 — PO Decision & Corrective Execution v1.4* (2026-12-08):
  - correct `QAN-BL-VOICE-14`, `QAN-BL-VOICE-15` (320 tokens as an evaluable trial value) and `QAN-BL-VOICE-16`;
  - bound the capability read (§4) and warm the provider at call start (§5);
  - verify locally before paying (§6), then resume real-provider validation on the SAME ledger in a fixed order, stopping
    if integrity fails (§7);
  - keep ITG-09 unweakened (§8); show Task 9's true post-merge state (§9);
  - push, open a Draft pull request, and run CI and the combined iOS gate (§10).
- **Not authorized and not done:** a merge, a deployment, a new budget or ledger reset, a provider change, and Task 10.
- **Evidence (outside the repository):** `E:\QANDEEL_REPORTS\CALL-RELIABILITY-CLOSURE-01\v1.4\`, made of:
  - `integrity\`, the 310-reply corpus before and after;
  - `paid\`, the stages and the SSE replay;
  - `sim\`, the simulated rehearsals.

  The one ledger is still `…\v1.3\paid\paid-ledger.json`, and its copy at the v1.3 stop is `paid\ledger-at-v1.3-stop.json`.
  Synthetic conversations only.

### 20.1 `QAN-BL-VOICE-14` — the reply is one message (§1)

- **Root cause.** The intent parser and the release guard treated everything after a valid action line as more reply
  text. The provider's own channel tokens were therefore released as sentences and spoken:
  - a closing role token, followed by its reasoning (`[[/assistant]] (analysis: …`);
  - a pipe-delimited channel token (`|final`).

  Because the parser then saw a second, unclosed `[[speech:`, the whole reply ended `MARKUP_MALFORMED`, and the VALID
  earlier action was discarded with it.
- **Correction (structural; no word list; nothing in the prompt changed).** Rule 5 of the intent parser: a reply is ONE
  message. It ends at the first of three things:
  - a protocol delimiter (`[[/` + letter, or `<|` + letter);
  - the end of an intent block, followed by anything but another intent line;
  - glued markup residue.

  After the end, nothing is heard, spoken or read, and an action line found there is counted as rejected, never
  executed. An action is executed only when its line is complete and validated. A malformed tail after a validated
  action no longer discards it. The release guard holds a possible delimiter until it is decided, and both routers stop
  at `MESSAGE_END`. Luna's thinking and speech are not restricted: this corrects how the application handles the
  output, not the model.
- **Local proof (§6).** The 310 captured real replies (v1.3 phase A and phase B) were replayed through the production
  parser and guard at delta sizes 1, 4 and 16:

  | Measure | Before | After |
  | --- | --- | --- |
  | Protocol text in heard | 2 (C04#7, C05#4) | **0** |
  | Results that differ between chunkings | 0 | 0 |
  | Actions kept | 18 | **20** (C05#4 `SHARED_WORLD_INVITE`, C04#7 `OPEN_INTRODUCTIONS`) |
  | Heard text equal to the Replay text | 310 / 310 | 310 / 310 |

  306 of 310 replies are byte-identical. In the other two (C03#3, C04#8), the same action is kept and only the internal
  tail is gone.
- **Real provider (§7 step 1).** Real-provider PASS:
  - **The 16 integrity and truncation cases.** The v1.3 request bodies were sent again (stage `truncation`, USD 0.003345)
    and each recorded SSE stream was replayed through the production router (`t91-truncation-replay.ts`, below).
    0 protocol text in heard; C05#4 → 99 characters + `SHARED_WORLD_INVITE`; C04#7 → 134 characters + `OPEN_INTRODUCTIONS`;
    C05#7 keeps `PUBLIC_DRAFT`.
  - **The combined Luna → Gemini Cruz path.** C05 (12 turns) and C01 (6 turns): 0 markup in heard, in a speech request
    or in a commit; heard is always a prefix of the released text. **C05#4 now speaks its reply and prepares the Shared
    World** (332 characters, `SHARED_WORLD_INVITE`).
- **The SSE replay's timing.** When a recorded stream's first event came later than 500 ms (the process's cold
  requests: C05#4 2 599 ms, C04#7 1 740 ms, C04#4 948 ms, C03#7 839 ms), only that first wait is shifted to 500 ms. Every
  later gap is replayed as recorded, and the real first-event time is reported beside the outcome
  (`firstEventShiftedMs`). Without the shift, the router's 2 s first-token deadline retried, and a retry has no
  recording. A second request is now refused with 503 and never answered by the loopback's default reply. Each of the
  16 replays made exactly one request.

### 20.2 `QAN-BL-VOICE-15` — dynamic completion (§2)

- **Correction.** `LiveReplyCompletion` sets four bounds:
  - **Speech:** a bound of 320 tokens (the PO's trial value), cut at a sentence boundary.
  - **Action reserve:** a separate 704 tokens, so a prepared action never competes with speech.
  - **Provider maximum:** 1 024, which equals the frozen QIR-004 FAST output reserve. The v1.4 first draft's
    320 + 1 000 broke QIR-004's budget invariant (26 320 > 26 024). The reserve was therefore fitted to the frozen
    budget: the longest action line in 310 replies is 919 characters, about 385 tokens. The contract was not raised.
  - **Timing:** a stall bound of 1.5 s, distinct from progress; a 15 s ceiling; the 2 s first-token deadline; the 5 s
    budget, which gates only a retry's start. No retry loop: one retry, only before any text.

  One rule, `decideStoppedStream`, is shared by both routers.
- **Before / after** on the same 16 bodies (real provider, the production router):

  | Case group | v1.3 (160) | v1.4 (320 + reserve) |
  | --- | --- | --- |
  | The 8 meaning-loss cases | 8 `WITHHELD_TAIL` | **7 COMPLETE** (C02#3, C02#5, C03#3, C05#8, C06#5, C09#2, C09#5); C01#6 still cut by the speech bound (566 output tokens wanted; 819 characters heard, a sentence end) |
  | The truncated draft / action cases | 4 `PUBLIC_DRAFT` cut; C05#4's action lost | C05#7 keeps `PUBLIC_DRAFT`; C05#4 and C04#7 keep theirs. C04#4, C04#5, C03#7, C08#9 and C08#10 wrote no action marker in this run, so it is **NOT TESTED** for them (a model choice; nothing was cut) |
  | Whole reply (generation) | ≤ 1.9 s at 160 | Complete replies end ≤ 4.0 s (C09#2: 881 characters, 4 017 ms); C01#6's speech bound at 4 031 ms. All are inside 5 s |

- **Free diagnostic (v1.3 bodies at 480 tokens, already paid in v1.3).** 8 of 70 "longer answer" replies exceed 160
  tokens; 3 exceed 320 (C01#6 and C03#3 at 480 or more; C04#4 at 388).
- **What the trial value means for a call (evidence for the PO; §2 "no permanent increase without the evidence").**
  - **C01#6 on the real combined path** (the "longer answer" line): 909 characters, 18 speech segments, **84 s of
    spoken audio**.
  - **Gemini TTS rate limit.** Long replies make speech requests in bursts. In C05#8 (589 characters, 13 segments) the
    14th speech request within about 55 s was answered `429` four times. The adapter's bounded backoff retried, then
    the call played the CALL-R-01 recovery line (`WITHHELD_TAIL`, heard 527 of 589, no silent loss). In C01#6, five
    `429`s were recovered by backoff, and all 909 characters were heard.
  - Across the two combined runs, 9 of 68 speech requests were answered `429` (0 of 92 in v1.3 at 160 tokens).
  - **The 320-token value is NOT made permanent.** That decision is the PO's, on this evidence.

### 20.3 `QAN-BL-VOICE-16` — the `4005 OVERLOADED` (§3)

- **Root cause (§19.7).** One bound, `frameBurst` (150 items), counted control messages and audio frames together
  behind one database answer. A resume's resend (about 100 frames) left about 1 s of margin.
- **Correction (the bound is derived, not raised).** Control and audio are admitted under separate bounds:
  - Control stays at `frameBurst`.
  - Audio is bounded by time: the resend window plus two database answers at the server's RPC timeout, that is
    2 000 + 2 × 5 000 = 12 000 ms. It is also bounded at 512 KB.

  The periodic lease renewal is awaited BESIDE the inbox, so audio is taken in real time while it waits. Only its
  consequence is enqueued, and it is checked against the epoch. The constants are server-only
  (`LIVE_CALL_ADMISSION`). The frozen `LIVE_CALL_LIMITS` shared with the phone is unchanged (its contract pins it).
- **Fault injection (Local fault-injection PASS; 6 tests).** The in-memory authority's `hold(op)` delays activation,
  renewal, resume or write.

  | Invariant | Test |
  | --- | --- |
  | No avoidable termination | 6 s of live audio behind a late activation, with no 4005 |
  | Bounded queue, no retry storm | three slow renewals in a row, one renewal at a time |
  | No silent loss, no duplicates | resume after a slow resume, with the resend and live audio: nothing lost, nothing stored twice |
  | Still bounded | frame 601 behind a held activation: OVERLOADED, once, and the call recoverable |
  | No cross-call interference | two concurrent calls: one refused under its own pressure, the other complete |

  The `4005` under real host pressure is proven only on the iOS gate (§20.9).

### 20.4 §4 — the bounded capability read

- **Correction.** `CallCapabilityRead.forTurn` gives each turn's capability read its own outcome:
  - **Bound:** 250 ms. Evidence: the healthy read's p95 is 1.3 to 2.6 ms, and the pre-provider stage's p99 is 8 ms.
  - **On FAILED or late:** the last-known-good reading is used only if it is valid (a decoded READ), recent (at most
    30 s old) and safe (the same verified person and the same conversation). Otherwise the turn is UNREAD: every gated
    capability is UNKNOWN, never AVAILABLE.
  - **On REFUSED:** a 401 / 403 or an invalid answer gives UNREAD and drops the kept reading. The cache never stands in
    for a permission.
  - **Late answers:** a late answer still refreshes or drops the kept reading.
  - **Size:** at most 512 people are kept.

  The source (`READ` / `LAST_KNOWN_GOOD` / `UNREAD`) travels in the turn's context. A prepared action is still
  re-validated when it is opened. Nothing is logged.
- **Local PASS (12 tests).** Covers normal, slow, failing, refused, stale, another conversation, recovery after a late
  answer, and the LRU bound, plus 2 reply-service tests in which a slow read no longer delays the first release.
  Real-provider: all 18 combined turns read `READ`. Slow and failing reads are NOT TESTED on the real Data API.

### 20.5 §5 — the provider warm-up at call start

- **Evidence.** v1.3's only first-token stalls were the process's first requests, and the cold first text was about
  1 s.
- **Correction.**
  - **The request.** One unauthenticated `HEAD /` per https origin (the brain, plus Vertex when a project is set), sent
    over the call's keep-alive agent.
  - **Limits.** At most once per 20 s per origin; never awaited; failures swallowed.
  - **When.** Fired after a call begins and after it resumes, never before HELLO.
  - **What it does not do.** No paid request, no added delay, no provider change.
  - **Placement.** It is bound only in `VoiceModule`, so `voice/call` imports no provider. The brain's origin comes from the
    one selection (`replyBrainOrigin`, beside `replyRouterFor`), and the speech origin from the Vertex configuration.
    Nothing under `voice/` reads the environment, which keeps the S8B-02 contract.
  - **A contract break, found and corrected.** The first v1.4 placement (`voice/live-call-provider-origins.ts`) read
    `process.env` and imported the Vertex configuration. That broke the S8B-02 voice foundation contract, and with it
    the forward-safety mirror (8 tests). It was moved as above, and no contract was changed.
- **Local PASS (7 tests).** The socket is reused by the next request; a throwing warm-up never reaches the call; the
  origin follows the one brain selection, and an unselected brain warms nothing.
  Real-provider: **NOT TESTED**, because the harness builds its own call, outside `VoiceModule`.
- **Observation.** The first turn of each combined run had first audio at 5.0 to 6.0 s although its text was ready by
  1.5 s. The speech request's own first byte was at most 1.0 s, so the gap is consistent with the process's first
  Vertex access token, which a connection warm-up does not cover. It is measured, not changed.

### 20.6 §6 — local verification before paying

| Check | Result |
| --- | --- |
| SSE replay through the production router (16 recorded real streams) | PASS: 1 request each; outcomes above |
| Integrity corpus, 310 replies × 3 chunkings | PASS (§20.1) |
| Actions, completion, back-pressure, capability, warm-up | the specs above, PASS |
| Replay `said` (22 streams through the guard, shim and runner, simulated) | PASS (the stand-in is not a model) |
| Barge-in | unchanged paths; C05#10 on the real path: applied, 0 packets after |
| Forward safety | PASS, inside the root contract run: 1 975 / 1 975 (§20.10) |

The old tree-equivalence argument (§19.1) is not used as proof for v1.4: every affected suite was rerun on the v1.4 tree.

### 20.7 §7 — the paid validation, and the stop

**Ledger.** It is the same file and was not reset:
- The guard wrote `RESUMPTION_V14`, once, at attempt 402. It records the authority, the halt it resumed from, the prior
  and new caps, and the settled amounts at resumption.
- `haltHistory` keeps the v1.3 halt (`stop:integrity:C05:markup-in-heard:4`, attempt 402).
- **Phase-cap redistribution** was documented in the guard before execution. Total attempts are unchanged. Luna attempts
  went from A 300 / B 150 to A 330 / B 120; USD subcaps stayed at A 0.75 / B 1.25; the hard cap stayed at 2.00.

| | Phase A | Phase B | Total |
| --- | --- | --- | --- |
| Settled at v1.3's stop | 0.035719 | 0.269579 | 0.305297 |
| Settled now | 0.039064 | 0.489669 | **0.528733 of 2.00** |
| Remaining | 0.710936 | 0.760331 | **1.471267** |
| Attempts | Luna 289 / 330 | Luna 55 / 120; speech 160 / 400 | 504 |

The v1.4 runs were:

| Run | Requests | Cost (USD) |
| --- | --- | --- |
| `truncation-v14` | 16 Luna | 0.003345 |
| `combined-v14-c05` | 12 Luna + 40 speech | 0.126387 |
| `combined-v14-c0102` | 6 Luna + 28 speech | 0.093703 |

Guard refusals: 0. No hidden requests.

**Order and results:**

| §7 step | Result |
| --- | --- |
| 1. C05#4 and the integrity cases | **Real-provider PASS** (§20.1) |
| 2. Truncation | **Real-provider PASS** for 7 of 8 meaning cases and the kept actions; C01#6 PARTIAL (speech bound); the 5 marker-less action cases NOT TESTED (§20.2) |
| 3. C03 ∥ C04 (fairness) | **NOT RUN** |
| 4. CALL-R-01 and the English line | **NOT RUN** (the recovery line itself played correctly on the real path in C05#8) |
| 5. Replay `said` (22 streams) | **NOT RUN** |
| 6. Combined Luna → Gemini | **PARTIAL:** C05 12 / 12 and C01 6 / 6 clean; C02 NOT RUN |
| 7. Arabic and Cruz | **PARTIAL:** 18 Egyptian Arabic turns on Cruz; no English call turn ran |

**The stop.** The combined run halted on the harness's own integrity condition `turn-never-ended:C01#6` (attempt 504;
`halted.B` in the ledger):
- The condition is "a reply's playout has not ended 60 s after it began". C01#6 is the "longer answer" line: 909
  characters, all heard, no markup, `WITHHELD_TAIL` by the speech bound. It ended at 85.8 s, because its audio is 84 s
  long.
- No output-integrity property failed. The 60 s condition was written for 160-token replies.
- **It is treated as §7's stop.** Changing the condition would relax a test condition to fit the implementation, and
  clearing a guard halt is a resumption. Both are the PO's decision. Steps 3 to 7 were therefore not continued.

**To resume (one command per step, on the PO's word, within the remaining caps).** Pass
`--ledger=<the one ledger> --po-authorized=2026-12-08`, with `--v14-resume` if the guard asks for it again, to these
stages:
- `--stage=combined --only=C02`, then `--only=C03,C04`;
- `--stage=lines`;
- `--stage=replay-said`.

The PO also decides whether the 60 s liveness condition should follow the reply's own audio length.

**Latency on the real combined path (18 turns):**
- Commit → first release: p50 905 ms, p95 1 587 ms.
- Commit → first audio: p50 1 536 ms; p95 5 976 ms (the two first turns: 5 049 and 5 976 ms, §20.5).
- Speech first byte: p50 596 to 611 ms, max 1 001 ms.
- Underrun: 0.

### 20.8 ITG-09 (`QAN-BL-CI-11`, §8)

`55f0e1b6` is unchanged and unweakened (§19.6). Its contract test is part of this push. The gate runs in CI on the pull
request (§20.9).

### 20.9 Push, pull request, CI and iOS (§10)

The branch is pushed as one Draft pull request. CI and the combined iOS gate (§19.9) run there; their results are read
and recorded on the pull request, not here. **No merge without the Product Owner's explicit authorization.**

### 20.10 Verification on the v1.4 tree

- **`apps/api`.**
  - `tsc --noEmit` is clean.
  - The full Jest run passed: 402 / 402 suites; 8 950 passed, 1 skipped, of 8 951.
  - It ran before the warm-up's placement fix (§20.5). The suites that fix touched were run again afterwards (54 / 54):
    the brain origin, the connection and the keep-alive transport.
- **Root contract suites** (`node --test tests/*.test.mjs`, after that fix): **1 975 / 1 975**, the forward-safety
  mirror included.
  - Before the fix, the same run had 11 failures: the S8B-02 voice foundation contract, and the forward-safety tests
    that replay it.
  - `npm run test:task-closure-governance-contract`: 25 / 25 on the final documentation.
- **Suites touched by v1.4.** All pass: reply intents, release guard, model router (OpenAI and DeepSeek), live-call
  deadline and transport, live call connection, capability read, live-call reply, keep-alive fetch and provider
  origins.
- **Contracts kept.** `LIVE_CALL_LIMITS` is literal and equal to the phone's. `voice/call` imports no provider.
  QIR-004's FAST budget is unchanged at 26 024.

### 20.11 Commits

- `4a875f35`: VOICE-14 / 15 / 16.
- `dda71b32`: §4 and §5.
- `4a3fdac3`: 1 024, contracts kept, v1.4 paid tooling.
- `7f242724`: the guard's simulated self-test never connects; the SSE replay.
- The replay's timing correction and this documentation change.

### 20.12 What is open, and the decisions requested

**`QAN-BL-VOICE-14`.** Its exit criteria are met on the branch, both locally and on the real provider for the affected
stage. It stays `DEFERRED — OWNED` until merge. The PO decides whether it still blocks release once merged.

**`QAN-BL-VOICE-15`.** The PO decides:
- the 320-token trial value, given 84 s monologues and the 429 bursts;
- whether a spoken reply should also have a time or segment bound;
- whether speech requests should be paced against the provider's per-minute quota (with `QAN-BL-VOICE-10`).

**`QAN-BL-VOICE-16`.** Locally corrected. Its exit criterion still needs the reconnect under load on the iOS simulator.

**§7.** The PO decides whether to resume steps 3 to 7, and how the liveness condition should be defined.

**Not run, and not recorded as passed:**
- fairness on the real provider;
- the recovery-line recordings;
- the Replay `said` real-model check;
- an English call turn;
- the warm-up on the real provider;
- slow and failing capability reads on the real Data API.

**Unchanged:**
- `QAN-BL-INTEL-07` is an independent critical blocker and was not worked on.
- The AI cost audit was not opened; this section's figures are its data.
- Task 10 is not started.

## 21. Final Closure Directive — closing change (2026-12-08)

**Authority.** The Product Owner's *TASK 9.1 FINAL CLOSURE DIRECTIVE — PO APPROVED* (2026-12-08):
- keep QANDEEL's personality (concise by default; no new prompt layer);
- no fixed speech-duration limit: liveness is judged by progress; stalls, barge-in, runaway and spend protections stay;
- 320 speech + 704 action tokens stay a trial technical setting;
- correct Gemini TTS `429` by pacing and admission that account for the audio ready to play and the quota available,
  without changing Luna, Gemini, Cruz, the quota or billing;
- resume the paid validation on the SAME ledger (no reset, no new budget), fix observations locally and continue;
- push and update the pull request. **No merge without the Product Owner's explicit authorization. Task 10 is not started.**

**Evidence (outside the repository):** `E:\QANDEEL_REPORTS\CALL-RELIABILITY-CLOSURE-01\v1.4\paid\` (`paid-combined-closure-*`,
`paid-lines-closure`, `paid-replay-said-closure`, `paid-truncation-closure`, `truncation-replay-closure`). The one ledger is
still `…\v1.3\paid\paid-ledger.json`. Synthetic conversations only.

### 21.1 Liveness without a duration limit (§2)

- **The harness's turn condition** (`scripts/t9-1/paid/t91-paid-call.ts`) is now progress-based: a turn fails only when
  nothing advances for 20 s (`TURN_STALL_MS`), with a 600 s runaway backstop (`RUNAWAY_MS`). The 60 s playout bound that
  stopped v1.4 at C01#6 is gone. On the rerun C01#6 (943 characters, all heard) ended at 93.8 s with no stop.
- **A segment's synthesis is judged by its progress** (`CALL_SPEECH_STREAM`, `call-reply.ts`): once its audio has started,
  it fails only when no audio arrives for 3 s; the route's whole-segment bound is kept as a backstop three times longer.
  Found on the real route (C02#3 of the rerun): the whole-segment bound cut a stream still arriving faster than real time,
  and the reply's last sentence was replaced by the recovery line. Proved on the fake provider (G6 re-anchored, G6b new,
  `call-speech-recovery-elapsed.t91-v12.spec.ts`), then on the real route: C02 run again, and C02#3 heard
  whole (704 of 704 characters, 62 s, no recovery line; §21.3).
- **Synthesis is paced to playback** (`CALL_SPEECH_PACING`, lookahead 10 s): a later segment is asked for only while at
  most 10 s of audio is produced and not yet played. The first two segments are never held. It shapes when speech is
  asked for, never what is said.

Nothing bounds how long QANDEEL may speak. Barge-in, the 15 s generation ceiling, the stall bounds and the spend guard are
unchanged.

### 21.2 Gemini TTS `429`: the instance's request rate (§3, `QAN-BL-VOICE-10`)

**What the real route showed.** Every `429` (`RESOURCE_EXHAUSTED`, never a Retry-After) came when 11 – 13 requests had
been accepted in the previous 60 s; one burst was accepted up to 21, and one dip refused at 7. The cleanest run, one call at
a time (C01 then C02, 76 requests), peaked at 13 a minute with no `429`. This project's capacity on this route is therefore
about 12 requests a minute, and it moves.

**The design kept** (`speech-admission.guard.ts`, `vertex-speech.config.ts`; every value PROPOSED, a governed setting):
- a token bucket for the instance: 15 a minute, burst 3;
- a `429` slows the rate ×0.7 (floor 6 a minute), empties the burst, returns the refused token and pauses every start for
  the provider's Retry-After, else 1 s; each quiet minute adds one a minute back;
- a reply's **first** segment is never held by the pacing (only by that pause): the start of a reply stays as fast as before;
- a **later** segment waits in order of when its call's audio runs out (`neededAt` = now + the audio still to play), so
  the call about to fall silent is served first (fairness between calls). Its wait is bounded by the longer of its retry
  budget and the audio still to play (less 2 s), and it leaves the queue the moment its reply is interrupted or the
  segment is no longer needed. A refused wait is `RATE_LIMITED` and takes no token;
- a reply's segments are admitted in their order (`admittedUpTo`): a later sentence never takes the rate before an earlier one.

**Rejected, on real-route evidence.**
- A fixed rolling-minute ceiling (18, 3 kept for first segments; run c0304b): `429`s were counted as starts and later
  segments starved.
- An adaptive rolling-minute ceiling (run c0304c): one `429` in 29, but after it nothing could start for 32 s.
- Merging segments into fewer requests: a piece's audio range must be exact (`server_register_call_reply_segment_v1`),
  and merged audio would make Replay estimate where each piece begins.

**Two calls at once (C03 ∥ C04), the same 24 turns each run:**

| Run | Admission | Speech requests | `429` | Turns ending on the recovery line | Integrity |
| --- | --- | --- | --- | --- | --- |
| c0304 | none | 90 | 55 | — (stopped by the attempt bound) | 0 |
| c0304b | fixed ceiling | 43 | 12 | 13 | 0 |
| c0304c | adaptive ceiling | 29 | 1 | 14 | 0 |
| c0304d | token bucket (kept) | 45 | 21 | 16 (C03 9, C04 7) | 0 |

- **Fairness holds.** Neither call starves: C03 heard 545 of 2 195 released characters, C04 779 of 2 449; first audio
  p50 2.7 s and 1.8 s.
- **Nothing is lost silently or duplicated.** Every lost tail is followed by the recovery line (`CALL-R-01/SPEECH`) and
  kept as `WITHHELD_TAIL`; the heard text is always a prefix of the released text; no speech is synthesized after an
  interruption.
- **The limit.** Two harness calls ask for about 20 – 25 speech requests a minute against about 12. No client-side
  admission can deliver all of it: within this capacity, the admission chooses the recovery line over silence and
  serves the calls fairly. Delivering every reply to two concurrent calls needs more provider capacity, which is a quota
  decision outside this directive (§21.9). A single call at a time is clean: C01 and C02 had 0 `429`, and C02 run again after the segment-timeout correction had
  12 of 12 turns whole.

**Local proof.**
- `speech-admission.rate.t91-closure.spec.ts`, 5 tests: burst then pacing, first segments unheld, `neededAt` order, the
  `429` pause, slowdown and recovery, a refused wait taking no token.
- `call-reply.spec.ts`, "two calls under one provider quota":
  - with room, strict order and no gap;
  - under a quota of 8, at most 6 refusals, with no recovery line and no duplicated sentence.

  Measured without the slowdown: 15 refusals. With no rate at all: 14 refusals and two recovery lines.

### 21.3 The paid validation, completed (§4)

| Item | Run | Result |
| --- | --- | --- |
| C01 + C02, combined Luna → Gemini (C02 was NOT RUN in v1.4) | c0102 | 24 / 24 turns, integrity 0, `429` 0; first audio p50 1.7 s, p95 4.1 s; C01#6's 94 s reply whole; C02#3's last sentence lost to the whole-segment bound, corrected afterwards (§21.1) |
| C03 ∥ C04 fairness and `429` handling | c0304 … c0304d | §21.2 |
| C02 again, after the segment-timeout correction (the Product Owner's follow-up) | c02r | 12 / 12 turns, integrity 0, `429` 0 (42 / 42 accepted); **C02#3 heard whole: 704 of 704 characters, 62 s, no recovery line** (8 segments, synthesis up to 3.1 s each); first audio p50 1.8 s; underrun 0 |
| CALL-R-01 and CALL-R-EN recordings (candidates for listening; the installed set untouched) | lines-closure | 10 / 10 takes (Arabic 1.9 – 2.6 s, English 2.4 – 2.7 s) |
| Replay `said` on the real model (Task 9's C-1) | replay-said-closure | below |
| The action cases v1.4 left NOT TESTED | truncation-closure | 5 / 5 complete, none cut; C04#4 keeps its `PUBLIC_DRAFT` (428 tokens; cut at 160 before); C08#10's draft action refused by Task 9's rule (brackets in the draft text), nothing spoken from it |
| `QAN-BL-VOICE-16` reconnect under load | iOS Targeted Gate on `c953b3f0` | ITG-03 lost its connection mid-call (`4008 SILENCE`, epoch 1) and the phone resumed: ACTIVE at a later epoch, the turn PLAYED_OUT. No `4005` anywhere in the gate |

**Replay `said` (C-1), 22 streams, Task 9's ten text cases and the call case, twice each.**
- The model now cites the person's words in 17 of 20 completed streams. Two streams failed at the provider
  (`UNKNOWN`). No range or topic was invented in any stream; no leak.
- 14 of 22 met the mechanical expectation.
- **Two field shapes are refused**, safely, by Task 9's validator (`INVALID_FIELDS`):
  - `part: recent with exchanges: 3` written as ONE value. The CAP-10 wording "part: recent with exchanges: N" is read
    literally. This happened in D2, L1 and R3e.
  - `said:` added to `part: choose`. Task 9 deliberately rejects `said` there (§18.1).

  The effect: the reply says it is preparing a Replay, and the app shows beneath it that it could not prepare it. These
  are Task 9's accepted copy and validator, which this directive keeps. They are admitted as `QAN-BL-AI-10`, not
  changed here.

### 21.4 `ITG-T9` in the combined iOS gate (Task 9's C-2 / BG-10)

- `ITG-T9` runs in the iOS Targeted Gate (`run-live-call-gate.sh`, `.maestro/itg-t9-reply-line.yaml`).
  - The proof server passes the REAL `ReplyIntentsService` (0233's capability read and writer over the gate's throwaway
    database, Personal Replay launched there) to the REAL live-call reply service.
  - The REAL `ReplyIntentsController` answers the phone's open and preference routes.
  - `POST /proof/reply-marker` makes the next synthetic reply end with a REPLAY action and a grounded preference.
- The case checks three moments: the reply line during the call, after the end, and the save.
- A `FAIL` turns the gate red.
- **Deviation from Task 9 §18.5.** It runs last, on its own call, after the touch checks, and not straight after ITG-03,
  so ITG-04's J3 and the UT checks keep their order.
- **Workflow.** The gate's live-call step allows 40 minutes (30 before; the last run took 18.5 min). The job's 90 is unchanged.
- **Contract.** `intel-live-01-ios-targeted-gate-contract.test.mjs` pins the case, with 12 planted regressions. The
  mobile proof world's forwarding has 4 tests.

### 21.5 CI on `c953b3f0`, and what this change does about it

- **iOS Targeted Gate (live call):** PASS (ITG-01 … 09; ITG-03 after the recovery above).
- **verify-api:** FAIL, at `live-call-reply-intents.t91-x2.spec.ts` X2-01 (the warm-up's first-request path). It is
  corrected here: X2-01 makes a warm-up turn first. **VAL-01** failed as its consequence.
- **iOS World gate, iPhone 17 en and ar:** FAIL with every Maestro case NOT TESTED.
  - Maestro launches timed out (`exit 124`) and the gate outlived its step time.
  - XCUITest passed, and iPhone SE / 16e passed.
  - This change touches no World code. The same runner flake appears on Task 9's runs. It is recorded, not waived, and lies within `QAN-BL-CI-04`'s existing
    scope (Maestro hangs that leave cases NOT TESTED); no new item.
- Android, the mobile contract gate, both release builds and the simulator boot smokes: PASS.

### 21.6 Cost and performance

- **Ledger:** USD **1.721999 of 2.00** settled. Phase A is 0.074933 of 0.10; phase B is 1.647067 of 1.90.
  - 995 attempts; no halt.
  - `haltHistory` keeps both stops.
  - Events: `RESUMPTION_V14`, `RESUMPTION_CLOSURE`, `CAPS_CLOSURE`, `CAPS_CLOSURE_R2` and `CAPS_CLOSURE_R3`:
    - R2 raised phase B's Luna attempt bound from 150 to 180, with USD unchanged.
    - R3 moved 0.35 of phase A's unused subcap to phase B (A 0.45 → 0.10, B 1.55 → 1.90) for the C02 recheck. The 2.00
      total and every settled figure are unchanged.
- **This directive: USD 1.193266.**
  - 0.417086 of it is the guard's conservative full reservation for c0304's 55 `429`s. The provider bills no refused
    request.
  - Since `CAPS_CLOSURE`, a `429` settles at 0 (`unbilled: http-429`).
  - By run: c0102 0.228067, c0304 0.531414, c0304b 0.090229, c0304c 0.073995, c0304d 0.084872, lines 0.013553,
    replay-said 0.034981, truncation 0.000887, c02r 0.135267.
- **Latency, one call at a time (c0102):**
  - commit → first release: p50 1.0 s, p95 2.2 s;
  - commit → first audio: p50 1.7 s, p95 4.1 s;
  - underrun: 0.
- **Two calls (c0304d):** first release p50 0.95 s; first audio p50 2.0 s, p95 7.5 s.

### 21.7 Verification on the closing tree

- `apps/api`:
  - `tsc --noEmit` is clean for `tsconfig.json` and `tsconfig.scripts.json`;
  - full Jest: **403 / 403 suites; 8 963 passed, 1 skipped**.
- **Root contracts** (`node --test tests/*.test.mjs`): **1 976 / 1 976**, the forward-safety mirror included.
- **Mobile:** `s806cp3-proof-world.test.ts`, 4 / 4.
- `npm run test:task-closure-governance-contract`: 25 / 25 on the final documentation; the root contracts above (1 976 / 1 976) ran on the final tree, documentation included.
- **Targeted suites:**
  - the rate admission, 5 / 5;
  - `call-reply.spec.ts`, including the two-calls quota tests (strict order and no gap with room; at most 6 refusals
    under a quota of 8, with no recovery line);
  - Gemini elapsed recovery, G0 – G6b;
  - X2-01 (CI's verify-api failure), corrected.
- **Not rerun** (the Product Owner's instruction): passing suites and paid cases this change did not affect.

### 21.8 Backlog (BG-08), effective from the merge of this pull request

| Item | Disposition | Why |
| --- | --- | --- |
| `QAN-BL-VOICE-14` | **CLOSED — TOMBSTONE** | Structural end of the reply. The spec replays both captured outputs. 0 internal text heard in every real run since (c0102, c0304b–d, C05). |
| `QAN-BL-VOICE-15` | **CLOSED — TOMBSTONE** | The Product Owner kept 320 + 704 as the trial setting (this directive). A validated action survives a malformed tail. The real-provider rerun keeps the meaning: 7 / 8, then the 5 action cases; C04#4's draft is kept. The value stays a governed setting. |
| `QAN-BL-VOICE-16` | **CLOSED — TOMBSTONE** | Control and audio bounds are separate and derived. The reconnect held under load on the iOS simulator (ITG-03, `c953b3f0`, no `4005`). |
| `QAN-BL-CI-11` | **CLOSED — TOMBSTONE** | `55f0e1b6`, with its contract and 7 negatives. ITG-09 PASSED on this pull request's head. |
| `QAN-BL-VOICE-09` | **CLOSED — TOMBSTONE** | LC-05 at the maximum length whatever the connection did (§2, §4.4, §17); proven by the real server order's tests. |
| `QAN-BL-VOICE-10` | **stays open**: owner → `UNASSIGNED`, status → `OPEN — UNASSIGNED`, still a release-readiness blocker | Delivered: F-01, visible failure classes, reduced bursts and retry amplification without harming first audio or barge-in, and breaker recovery. Open: "the capacity framework is confirmed before release". About 12 requests a minute serves one call, not two, and raising it is a quota decision this directive excluded. |
| `QAN-BL-VOICE-12` | stays open: owner → `UNASSIGNED`, `OPEN — UNASSIGNED` | Its exit needs the Product Owner's decision on the intended behaviour and a physical-phone proof; neither was in this directive. |
| `QAN-BL-VOICE-13` | stays open: owner → `UNASSIGNED`, `OPEN — UNASSIGNED` | Implemented and unit-proven, and the log collector is repaired. A first socket closed before HELLO was not observed on the simulator, so the proof under load is still missing. |
| `QAN-BL-AI-10` (new) | admitted, `MEDIUM`, `OPEN — UNASSIGNED` | §21.3: two Replay field shapes the real model writes are refused. Safe, but the reply announces a Replay that is not prepared. |
| `QAN-BL-CI-12` (new, §21.10) | admitted, `MEDIUM`, `OPEN — UNASSIGNED` | `ITG-T9`'s first run: the flow reads Arabic only on an English simulator, and its in-call door is a synthetic touch the simulator dropped; `UT-3` waits for what J3 never draws. A correction is prepared on a side branch; the navigation needs the Product Owner's decision. |

Task 9's C-1 and C-2 are discharged: C-1 ran (§21.3). C-2 ("run `ITG-T9`, or a documented exception") is discharged by
the documented exception EX-T91-01 (§21.10): `ITG-T9` ran and FAILED on the harness. It is NOT a pass: Task 9's reply line
has no iOS UI proof yet (`QAN-BL-CI-12`).

### 21.9 Remaining limits

- **Concurrent calls exceed this project's Gemini TTS capacity** (about 12 requests a minute). Two calls at once lose
  sentences to the recovery line (16 of 24 turns in c0304d). It is fair and never silent, but not whole. More capacity
  (the provider quota or a provisioned throughput) is the Product Owner's decision (`QAN-BL-VOICE-10`).
- The 320 + 704 setting is a trial value.
- `QAN-BL-AI-10`: the two Replay field shapes.
- The iOS World gate's iPhone 17 Maestro launch timeouts (§21.5; `QAN-BL-CI-04`), and on `d5bd6c87` S-LAND,
  X-PAN-ZOOMED and X-PAN-AFTER-PINCH (§21.10, EX-T91-03; `QAN-BL-CI-04`).
- `ITG-T9` FAIL and `UT-3` FAIL on `d5bd6c87` (§21.10, EX-T91-01 / 02; `QAN-BL-CI-12`): Task 9's reply line has no iOS UI
  proof yet; its server-side recording and the app's in-call return are proven otherwise.
- Unchanged: `QAN-BL-INTEL-07` (not worked on); the AI cost audit not opened (§21.6 is its data); INTEL-SEMANTIC-REVIEW-01
  and the earlier Replay, analysis and map decisions untouched; Task 10 not started.

### 21.10 The merge gate on `d5bd6c87`: the Product Owner's conditional authorization and the documented exceptions

**Authority.** The Product Owner (2026-12-08), after reviewing the GitHub evidence on `d5bd6c87`:
- verify locally that the return to the Conversation works and that the reply line appears;
- correct the test's language and navigation if the problem is shown to be the harness's;
- review the World gate's S-LAND, X-PAN-ZOOMED and X-PAN-AFTER-PINCH against earlier runs;
- do not reopen Task 9.1 or the paid tests;
- **if every remaining failure is shown to be the test environment's or the harness's, not the app's code, the merge is
  authorized with documented exceptions; if a real app defect is shown, no merge before it is corrected;**
- no new full CI cycle only for a harness correction; no FAIL or NOT TESTED is recorded as PASS.

**CI on `d5bd6c87` (run 48054846756 and its siblings), as it is:**

| Check | Result |
| --- | --- |
| API CI (verify-api, VAL-01), Mobile CI, Android, release builds, boot smokes | PASS |
| iOS Targeted Gate, ITG-01 … ITG-09 | PASS; ITG-03 **PASS AFTER RECOVERY** (a `4008` at epoch 3, the one recorded exception); no `4005` |
| iOS Targeted Gate, `ITG-T9` | **FAIL** (EX-T91-01) |
| UI touch checks (separate; never a verdict) | UT-1 PASS, UT-2 PASS, **UT-3 FAIL** (EX-T91-02) |
| iOS World gate, iPhone 17 en | PASS |
| iOS World gate, iPhone SE / 16e en | **FAIL**: S-LAND, X-PAN-ZOOMED (EX-T91-03) |
| iOS World gate, iPhone 17 ar | **FAIL**: X-PAN-AFTER-PINCH (EX-T91-03) |

**EX-T91-01 — `ITG-T9` FAIL: the harness and the simulator's touch delivery, not the app.**
- **What passed.** The proof server's REAL writer recorded the prepared action and the preference
  (`host/t9-07-recorded.json`: a REPLAY with `part: choose`, `PROPOSED`, `UNRESOLVED`; `REPLY_LENGTH` `ALWAYS_BRIEF`
  `PROPOSED`), and the reply was heard whole (`t9-06-played-out`).
- **The language (the harness).** Every text the flow waits for is Arabic only. The simulator ran English (the band read
  "Conversation, the call continues"), so even a drawn line could never match.
- **The navigation (the simulator, below the app).** The flow tapped the band's door at 78, 86, on "‹ Conversation", 2:24
  into the call. The flow's own simulator log covers the tap (12:48:26.873 – 27.343):
  - backboardd took the touch-down (`contact 2 presence: touching`);
  - it then skipped ten events of that path (`didn't see a previous touch down or range-in event for pathIndex:2;
    skipping event`);
  - when the synthetic digitizer detached, the contact was still `touching; locked`, and the path was cancelled
    (`canceling paths`).

  The app received a cancelled touch, so React Native's Pressable fired no `onPress`, and the reader stayed on the
  Analysis (the hierarchy and the screenshot). This is the mechanism the INTEL-LIVE-01 record documents for runs 4 – 6,
  for which the Product Owner made the functional cases touchless (2026-11-25).
- **The app path, proven locally.** A component test over the real composition, owner and controller
  (`s8b-06-cp3-call-composition`, "during a call the band's own control returns the Analysis to the Conversation; the
  call goes on") passes. Negative control, by in-place revert: with the control's handler disconnected it fails
  (`Unable to find … qandeel-depth-conversation`); restored, it passes. Android's system Back, which calls the same
  `cross('CONVERSATION')`, was already covered (R1).
- **The correction, prepared and not merged.** Branch `ci/itg-t9-harness-correction` (`ad33b437`; no pull request, so
  no CI was started):
  - the flow reads each text as one Arabic | English alternation, from `copy.ts`;
  - the gate contract pins both languages and refuses a match-anything text (planted: the Arabic-only flow and a `.*`
    text each fail it; the contract passes 9 / 9);
  - the component test above.

  The in-call navigation itself is not corrected. The Product Owner withdrew the one repeat of a dropped tap in favour of
  touchless steps, and no touchless way to the Conversation exists without a validation seam into the depth composition.
  That choice is the Product Owner's (`QAN-BL-CI-12`).
- **What this does not prove.** Task 9's reply line has no iOS UI proof yet, in any of its three moments.

**EX-T91-02 — `UT-3` FAIL: the harness.**
- `UT-3` taps End on the second call (opened by `UT-2`'s tap, which G1.2 takes to the Analysis), then waits for the call
  entry. The person's own End leaves them on the Analysis (J3), where the entry is never drawn. This is the expectation
  ITG-04 corrected after run 45571644129.
- The server ended that call `USER_ENDED`. It failed identically on `c953b3f0`. The UI touch checks change no exit
  status by design.

**EX-T91-03 — the World gate's three cases: the test environment, not the app.** `c953b3f0` → `d5bd6c87` changes no
World file (`itg-t9-reply-line.yaml` and the proof world's forwarding only), and no World code is in this pull request.

| Case (cell) | On `d5bd6c87` | The same World code on `c953b3f0` (run 48027334347) | Elsewhere |
| --- | --- | --- | --- |
| S-LAND (SE / 16e) | FAIL. Maestro's landscape expansion tap (`sl-lx`) timed out (`exit 124`), so the expansion was never asked for. Every placement check read "inside": the handle in landscape and in portrait again. | PASS | The same signature on #430's iPhone 17 en (`QAN-BL-CI-04`) |
| X-PAN-ZOOMED (SE / 16e) | FAIL: measured 0, −35 for a 0, −60 drag; worst pair 26 pt; 5 pairs | PASS | The same five-star measurement (0, −35; worst 26 pt) on main `f86d817d` (run 47798808449) |
| X-PAN-AFTER-PINCH (17 ar) | FAIL: median −106, 0 for −120, 0, as on passing runs; worst pair 72 pt. One pair (144 at 201, 475 → 151, 457) moved −50, −18 while the others moved −106, 0. | PASS | PASS in every other run compared where it ran (10 runs, 2026-12-05 … 08) |

They fall within `QAN-BL-CI-04` (progress note added); no new item.

**Verdict.** No real app defect was found. Every remaining failure is the test environment's (the simulator's touch
delivery, Maestro timeouts, a pan measurement) or the harness's (`ITG-T9`'s language, `UT-3`'s expectation). Under the
Product Owner's authorization, pull request #432 is merged with EX-T91-01 … 03. No case is recorded as PASS that did not
pass. Task 9.1 is not reopened, the paid tests are not rerun, and Task 10 is not started.
