# QANDEEL RECOVERY-01 Task 9.1 — `CALL-RELIABILITY-CLOSURE-01`: Implementation Record v1

**Status:** `LOCALLY IMPLEMENTED / LOCALLY VERIFIED / READY FOR CONTROLLED INTEGRATION — NOT PUSHED — NOT MERGED — NOT CLOSED` (2026-12-07; Directive v1.1, Addendum v1.1-A and the T91-X1 evidence review in §17).

This is a candidate record. It is not a closure (BG-09). Nothing in it binds until the Product Owner accepts it and the
change is integrated after Task 9.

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
