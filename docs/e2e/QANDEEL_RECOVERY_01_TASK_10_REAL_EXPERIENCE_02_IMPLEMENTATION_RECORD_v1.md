# QANDEEL RECOVERY-01 Task 10 — `QANDEEL-REAL-EXPERIENCE-02`: Consolidated Implementation Record v1

**Status (closure preparation, 2026-12-10):** `CLOSURE PREPARED / READY FOR PO ACCEPTANCE AND MERGE DECISION — DRAFT PR #433 ON BRANCH
qre/qandeel-real-experience-02 (BASE 1d3e28c0) — CI READ ON 9c5c9ab6 WITH PROPOSED EXCEPTIONS EX-T10-01 … 04 AWAITING THE
PRODUCT OWNER (§3.4) — NOT MERGED, NOT DEPLOYED — iOS SWIFT HOST TESTS EXECUTED (79 OF 79); THE iOS SIMULATOR xcodebuild TESTS
NOT EXECUTED — REAL-DEVICE RESUMPTION NOT DEMONSTRATED — TASK 11 NOT STARTED`.

Task 10 is the Product Owner's real acceptance of QANDEEL on a physical Android phone (HONOR), with the approved
providers: Luna (`gpt-6-luna`), OpenAI `text-embedding-3-small`, Speechmatics, Gemini TTS (`en-us-cruz`) with Task 8's
Dynamic Vocal Performance. It was run as natural use, with no script. It is not closed by this record: it closes on the
Product Owner's final acceptance and merge authorization. Nothing here authorizes a push, a merge or a deployment.

This record consolidates the reports written during the task. They, the experience database (`qre2`) and all evidence
are preserved outside the repository in `E:/QANDEEL_REPORTS/QANDEEL-REAL-EXPERIENCE-02/`. Personal conversation content
is not reproduced here.

## 1. Course of the task

| # | Date | Event | Product Owner's verdict |
|---|---|---|---|
| 1 | 2026-12-08 | Natural call 1 (599 s) | NOT ACCEPTED: the voice left the Egyptian dialect; the whole-call Replay and the exported video showed no analysis; the export was slow |
| 2 | 2026-12-09 | Correction Round 01 (one consolidated round) and its fidelity addendum | Replay and Export corrections accepted as sufficient; deep knowledge deferred to `INTEL-SEMANTIC-REVIEW-01` |
| 3 | 2026-12-10 | Natural call 3 (313 s; Focus Resolution at `low` as an experimental configuration) | dialect, voice, intelligence and interruptions accepted; **silent replies NOT ACCEPTED** |
| 4 | 2026-12-10 | Final Targeted Correction — Silent Reply Reliability (causes, credential warm-up, failure telemetry) | warm-up and classification approved; the silent abandonment must be corrected |
| 5 | 2026-12-10 | Reversible Interruption (protocol v4, server, phone, Android and iOS engines) | one natural confirmation call authorized |
| 6 | 2026-12-10 | Confirmation call (173 s, 11 exchanges) | noticeable improvement in interruptions and naturalness; a "zero" the person never said |
| 7 | 2026-12-10 | Final Interruption Correction (false numeric transcription, narrowly scoped) | keep as is; do not extend; prepare closure |
| 8 | 2026-12-10 | Final PO Decision Before Closure: the conversation list that moved by itself (§4.1) | correct inside the task, no deferral; corrected and verified on the phone |

## 2. What was implemented

### 2.1 Correction Round 01 (2026-12-09)

- **A — spoken language and dialect continuity.** Cause, shown by paid tests the Product Owner approved: mid-conversation
  the model often declared no speech marker, so the product sent no stated identity and the voice's accent was left to
  the provider (the same Egyptian text was heard once Egyptian, once Gulf). Correction: the language and dialect in
  effect are carried as state from reply to reply (`apps/api/src/speech-rendering/spoken-language-continuity.ts`, wired in
  `conversation/live-call-reply.service.ts`); a change the person asks for is respected. Synthetic validation: a stated
  identity on 11 of 11 replies (9 of 11 before). Copy rows TM-05 (approved as written) and the lighter TM-06 (applied) in
  `conversation/behavioral-response-policy.service.ts`: QANDEEL does not claim an audible change it cannot verify.
- **B — analysis throughput and Replay completeness.**
  - `model-router/retry-replay-brain-client.ts` wraps the four analysis roles: after a provider failure of the same source
    turn, earlier answers are replayed rather than paid for again.
  - Focus Resolution deadline default 8 s → 16 s, from measurement (at a 20 s bound, 108 of 108 succeeded, 43 of them
    after more than 8 s; longest 13.46 s). The 8 s bound cut answers in progress (133 of 335 attempts in call 1).
  - Replay: knowledge committed after the recording ended is no longer bunched at the last certified instant. It is
    stepped through in a closing sequence after the audio (`replay-cosmos/timeline.ts`, `camera-plan.ts`, `frame.tsx`,
    `export-schedule.ts`, `ReplayCosmosWorld.tsx`). The temporal rule is kept: nothing is shown before its supporting
    speech and nothing is backdated. The Product Owner approved this change of the closing decision.
  - `reading_embeddings = 0` was checked and is the expected result of no Reading being formed (see §5).
- **C — export performance.** Cause: one frame per display refresh (a per-frame zero-delay yield). Correction: a
  time-sliced yield (`replay-export/export-yield.ts`, wired in `replay-video/runtime.ts`). On the HONOR: a completed
  09:45 video, encoder 163.5 s with the player paused; 323 s with the player playing (before: about 27 frames a second,
  and the export was cancelled by opening another Replay, not failed).
- **Fidelity addendum.** Lane B (provisional attention) is drawn in the video scene; the closing is guided, shot by shot
  (`guidedReplayClosing`); unassociated attention marks follow ONE shared rule for Live, Replay and Export
  (`attentionFieldOf` in `cosmos/core/stage.ts`: a view-anchored band; the camera never moves for a mark; a mark never
  implies belonging to the topic on screen — the Product Owner rejected the earlier placement for that reason). The
  shortened-interval line is hidden on the frame; its announcement is kept.

### 2.2 Silent Reply Reliability (2026-12-10)

Causes established on natural call 3 (6 of 18 replies silent or cut):

- **First reply late.** The speech credential was fetched cold inside the first reply (2.3 – 4.0 s). Strongly supported,
  not proven. Correction: one shared token source for call replies, warmed at start
  (`voice/vertex-speech/vertex-speech.auth.ts`, `voice/voice.module.ts`), and a 4 s bound on the wait
  (`CREDENTIAL_WAIT_MS`, `vertex-speech.adapter.ts`). On built code: 3.5 s cold → 0 ms.
- **Silent abandonment (exchange 5).** A 0.3 s voiced sound cut QANDEEL's reply; nothing was recognized, no turn
  followed, and nothing resumed the reply: 15 s of silence. Corrected by §2.3.
- **Mid-thought commits (four exchanges).** The 800 ms commit silence closed the turn while the person paused; the
  barge-in that followed was legitimate. Not changed (no blanket endpointing increase was authorized).
- The provider's "failed" rows in those exchanges were the application's own cancellations.
- **Telemetry:** `synthesis_failure` (the provider failure's closed class) and `reply_unheard` (`person_continued`,
  `next_turn_before_audio`, `next_turn_before_heard`, `barge_in_no_turn`).

### 2.3 Reversible Interruption (2026-12-10)

The phone still yields at once. The server no longer treats a speech onset as a final decision; it decides by what the
sound became, with the existing turn lifecycle. No word list, no added pause, no change to endpointing or to the barge-in
detector, no regeneration.

- **Protocol v4** (`qandeel.live-call.v4`) = v3 plus one server → phone message, `REPLY_RESUME {callTurnIndex,
  fromChunkSeq}` ([statement](../voice/QANDEEL_LIVE_CALL_PROTOCOL_v4.md)). v1 – v3 are frozen and untouched; a phone that
  does not offer v4 behaves exactly as before.
- **Server** (`voice/call-turn/call-reply.ts`, `live-call-turn.engine.ts`, `voice/call/live-call.connection.ts`, the
  gateway): under v4 a `BARGE_IN` holds the reply. A committed turn (spoken or typed), a draining call or a closing
  connection confirms the interruption, exactly the earlier final behaviour. An utterance that ends with nothing
  recognized, or no speech heard by the server for the existing 800 ms after the onset, resumes the reply from the first
  packet not heard, re-sending packets already produced.
- **Phone** (`apps/mobile/src/voice-call/`): `REPLY_RESUME` is honoured only for the reply the phone cut, while no newer
  turn was committed, the reply was not closed and the call is not held.
- **Native engines:** `ReplyLedger.reopen` in Kotlin and Swift, the same rule (only the newest reply, only if it is the
  one the last cut struck; a packet already admitted is never admitted twice), bridged as `resumeReply`.
- **Recording:** the QANDEEL track records the resumed part where it was really heard, with a silence gap.
- **Telemetry:** `interruption` = `provisional`, `resumed_no_turn`, `resumed_no_speech`, `resumed_false_numeric`,
  `confirmed_turn`, `confirmed_text`, `confirmed_closing`, `confirmed_cannot_resume`.
- **Timing thresholds added: none.** Only the existing 500 / 800 ms endpointing and the recognizer's final.

### 2.4 False numeric transcription (2026-12-10)

Three recorded incidents: the recognizer returned a 240 / 300 / 320 ms voiced sound as "0." (band HIGH), which stood as
the person's turn. 3 of 101 spoken turns across five calls. Inside the reversible interruption only
(`falseNumeric`, `live-call-turn.engine.ts`), an utterance is non-conversational only when all three hold:

1. its whole transcript is a bare numeral (digits and punctuation);
2. its speech lasted under 400 ms (`FALSE_NUMERIC_MAX_SPEECH_MS`: measured on the incidents, not a rule of language);
3. it was made over a reply that can go on: a held reply (it resumes) or a reply still playing that the phone never cut.

Everything else stays the person's turn: a numeral while QANDEEL is silent, a longer numeral, a numeral with any word, a
numeral over a reply that cannot be taken up again. The recognition is observed whole whatever the outcome
(`FALSE_NUMERIC`), and counted (`false_numeric` = `resumed`, `reply_continued`, `kept_turn`).

**By the Product Owner's decision this is not extended to periods when QANDEEL is silent.** Two of the three incidents
were not over an active reply and would still be committed and answered (§4, L-2).

## 3. Verification

### 3.1 Passed (executed)

| Scope | Result |
|---|---|
| Reversible interruption and false numeric, server (`live-call-turn.reversible-interruption.t10.spec.ts`): the Product Owner's eight cases, the three incidents as fixtures, seven negative controls (numeral while silent, older phone, numeral at the threshold, longer numeral, numeral with a word, short non-numeral, Arabic-Indic numeral), speech after a resume, a numeral followed by speech | 22 of 22 |
| Protocol v4: parser, gateway negotiation, v1 / v2 / v3 contracts unchanged | pass; contracts 28 of 28 |
| Phone session (`live-call-reply-resume.t10.test.ts`): offer, resume without duplicate, superseded reply never resumes, reply not cut, exact message | 5 of 5 |
| **Android engine rule** (`ReplyLedgerTest`, Gradle `testDebugUnitTest`, results file read): includes the two `reopen` tests | 10 tests, 0 failures |
| Credential bound and warm-up; `reply_unheard` classification; telemetry census | pass |
| Correction Round 01: dialect continuity, retry replay, closing sequence (9 of 9), export yield, Lane B, pixel-parity pins | pass |
| Android build with every change (`qre02-corr2.apk`), installed and used for the confirmation call | built and used |
| REAL-03 exchange 5, the recorded microphone track through the production endpointer: the reply would resume at 55.5 s, about 0.8 s after the sound ended, in place of 15 s of silence | replayed, no cost |
| Running stack: v4 offered → v4 selected; v3 offered → v3 selected | confirmed |
| Final consolidated regression on the final code (2026-12-10), mobile: type check clean; the whole Jest suite | 388 suites, 4696 passed, 3 skipped, 0 failed |
| Final consolidated regression, API: type check clean; the whole Jest suite | 407 suites, 9008 passed, 1 skipped, 0 failed |
| Root contract tests (`tests/*.test.mjs`), ONE complete run on the final code, after the conversation-list correction (2026-12-10). An earlier whole run had found six pinned expectations the approved changes had moved, in four contracts (`s7-03-replay-composite-visual-proof`, `s8b-04-qandeel-voice`, `reference-attention-focus-evaluator`, `thread-lifecycle-cross-session-continuity`), with `forward-safety` failing only as their consequence. Each pin was RE-ANCHORED to the approved change, with its reason written beside it, and the S7-03 negatives are planted in the lines as they now read. No product code was changed for this | **1976 of 1976, 0 failed**; task-closure governance 25 of 25. The one remaining failure of the earlier runs, `tests/canonical-home-placement-engine-stress-runner.mjs`, was a test-DISCOVERY artefact and not a contract failure: it is a helper program that `canonical-home-placement-engine-contract.test.mjs` starts under `ts-node` (that contract passes); it was picked up only because those runs used the pattern `tests/*.mjs`, which no project script or workflow uses |
| Conversation-list correction (§4.1): `surface.test.tsx`, six new tests and the earlier device-finding test given the content's real heights; four of the new tests fail on the code as it was | 36 of 36; the affected folders (`conversation`, `replay-entry`, `original-audio`, `integration`) 93 suites, 911 passed, 0 failed; type check clean. The whole mobile suite above was not repeated |

### 3.2 Not executed

- **At closure preparation, before the push (superseded by §3.4):** no iOS test of this task had been compiled or run
  (no Swift toolchain exists on the development machine) and no CI had run on this branch.
- **After CI on Draft PR #433 (§3.4), still not executed:** the iOS engine + adapters tests under `xcodebuild test` on
  the iOS simulator, the iOS Release simulator app build producer with its boot smoke, and two of the three iOS Replay
  gate cells. Their jobs were never given a macOS runner. None is recorded as a pass.
- The Android engine bridge (`CallAudioEngine.resumeReply`) has no instrumented test; it is covered through the ledger
  rule and the phone session tests.

### 3.3 Real-device behaviour not demonstrated

- **Resumption of a held reply on a real phone was not demonstrated, on Android or on iOS.** The confirmation call
  contained no sound that produced no recognition, and the engine's observations are not persisted, so no resume can be
  shown from it. The call does show: no abandoned reply, no long silence, three genuine interruptions handled.
- The false-numeric handling was implemented after the confirmation call and has not been exercised on a device; no
  further paid validation was authorized.
- The first-reply correction: 3.9 s from the end of the first turn to the reply in the confirmation call (2.7 – 3.8 s
  for the others). The cold-credential cause remains strongly supported, not proven.

### 3.4 CI on Draft PR #433 (read on `9c5c9ab6`, 2026-12-10) and the proposed exceptions

Draft PR #433: `e7fe0bdb` (the task) and `9c5c9ab6` (Mobile CI's lint: the conversation list's two ref writes moved
out of render into a layout effect; no behaviour changed). The Product Owner reviewed the runs independently. No FAIL,
cancelled or unexecuted job is recorded as a pass. The exceptions below are PROPOSED; none is approved by this record.

| Check on `9c5c9ab6` | Result |
|---|---|
| Mobile CI: fast mobile contract gate (lint included), Android release APK, Android emulator boot smoke | PASS |
| S8B-06 native call tests: iOS engine + coordinator (`swift test`, macOS host) | **PASS, 79 of 79**, the two `reopen` tests of the reversible interruption among them |
| S8B-06 native call tests: Android module JUnit (Kotlin) | PASS |
| iOS Targeted Gate (live call): ITG-01 … ITG-09, on the app built for the iOS simulator from this head | PASS |
| iOS Targeted Gate: `ITG-T9` | **FAIL** (EX-T10-02) |
| UI touch checks (separate; never a verdict) | UT-1 FAIL (its flow exceeded its 120 s bound: INFRASTRUCTURE), UT-2 and UT-3 NOT TESTED |
| iOS World gate: iPhone 17 en, iPhone 17 ar | PASS |
| iOS World gate: iPhone SE / 16e en | **FAIL**, at "Set the simulator language and prove the driver" (EX-T10-04) |
| iOS Replay gate: iPhone 17 ar | PASS |
| iOS Replay gate: iPhone 17 en, iPhone SE / 16e en | **NOT EXECUTED** (cancelled; EX-T10-03) |
| S8B-06 native call tests: iOS engine + adapters (`xcodebuild test`, iOS simulator) | **NOT EXECUTED** (cancelled; EX-T10-03) |
| Mobile CI: iOS Release simulator app build producer; its boot smoke (skipped after it) | **NOT EXECUTED** (cancelled; EX-T10-03) |
| Mobile CI: validation evidence (VAL-01) | FAIL, only as the consequence of the cancelled iOS build producer |
| API CI `verify-api` | **FAIL** at CALL-ATTR-01 T-2 (16 of 18) on the first PostgREST line; corrected, see EX-T10-01 |

**EX-T10-01 — CALL-ATTR-01 T-2, B2 / B3: the proof's expectations were out of date; CORRECTED, not an exception to keep.**
- *Cause.* The proof expected a recovered call half to ask again for the whole chain (one new ledger row per
  first-attempt row). Task 10's retry replay (§2.1, `retry-replay-brain-client.ts`) hands back the segmentation answer
  the first attempt already has, so the recovery made one attempt (focus resolution), not two. B2 compared two rows with
  one; B3 counted "twice the first attempt". Every other check passed, the teardown included. The application did what
  Task 10 intends.
- *Correction* (`apps/api/scripts/call-attr-01-attribution-proof.ts`; the proof only, no product code). The contract is
  not weakened. B2 now checks: the first attempt's rows are unchanged by the recovery; every layer that still owed an
  answer is attempted again under the same payer, Session and source turn; the work that succeeded is neither requested
  from the provider nor given a second ledger row; every provider request of the recovery is one accounted row; the
  recovery is numbered attempt 2 and settled once with the reported usage. B3 still requires the 42501 refusal before
  any provider request, and now compares the turn owner's ledger row for row before and after the refused attempt and
  requires the refused person's ledger to be empty.
- *Evidence.* Run locally through a real PostgREST (v16.6) over a throwaway clone of the local experience database,
  with DeepSeek's transport replaced as the proof always replaces it (no provider, no cost): **22 of 22**, teardown
  T1 – T3 included; the clone was dropped afterwards. API CI's other PostgREST lines and any step after this one did
  not run on `9c5c9ab6`, because the loop stops at its first failure: they are NOT EXECUTED on that head.
- *Limit, stated.* The replay store is one per process. The proof's second worker instance runs in the same process, as
  it always has. A recovery in another process starts with an empty store and asks for the whole chain as before
  Task 10; the proof does not exercise that case.

**EX-T10-02 — `ITG-T9` FAIL: the same failure as Task 9.1's EX-T91-01 (`QAN-BL-CI-12`), present on `main` before Task 10.**
- The failing assertion is the same in three runs: the in-call reply line (`qandeel-reply-action-in-call-<turn>`, the
  Arabic text) not visible after the tap on the door back to the Conversation. Runs: 48082076824 (Task 9.1 head
  `870e4e2c`), 48082130109 (`main` `2fd1dd22`, before any Task 10 change), 48576737013 (this head). ITG-01 … ITG-09 pass
  in all three.
- Task 9.1's record §21.10 established the cause as the harness and the simulator's dropped synthetic touch, not the
  app, and the Product Owner authorized that merge with the exception. `QAN-BL-CI-12` stays OPEN.
- *Not claimed.* This run's simulator log was not re-examined for the dropped touch, so the mechanism is carried from
  Task 9.1 by the identical signature, not proven again. `ITG-T9` is a FAIL on this head. No product change is proposed.

**EX-T10-03 — four macOS jobs cancelled without running: no runner was given to them.**
- GitHub's annotation on each: "The job was not acquired by Runner of type hosted even after multiple attempts", with
  the notice of macOS arm64 capacity constraints. Jobs: iOS engine + adapters (`xcodebuild test`), iOS Release
  simulator app build producer, iOS Replay gate iPhone 17 en, iOS Replay gate iPhone SE / 16e en. On the earlier head
  `e7fe0bdb` the same workflows were cancelled when `9c5c9ab6` was pushed.
- These are NOT EXECUTED on either head. What does stand for iOS native compilation on this head: the Swift package
  compiled and passed on the macOS host (79 of 79), and the iOS Targeted Gate, the two iPhone 17 World gate cells and
  the iPhone 17 ar Replay gate cell each built the application for the iOS simulator and ran it. The adapters' own
  simulator tests have no result.

**EX-T10-04 — iOS World gate, iPhone SE / 16e en: the Maestro driver never proved ready.**
- The job failed in "Set the simulator language and prove the driver", before any World case: "INFRASTRUCTURE: the
  driver did not prove ready; one clean recovery", then "INFRASTRUCTURE: driver still not ready" ten minutes later. No
  case ran on that device: NOT TESTED there. Both iPhone 17 cells passed.

## 4. Documented limitations (findings; none is waived)

- **L-1.** A brief acknowledgment the recognizer writes as letters becomes a turn and is answered; only a sound that
  yields no recognized turn resumes the reply.
- **L-2.** A false "0." while QANDEEL is silent is committed and answered (two of the three recorded incidents). Not
  extended, by the Product Owner's decision: there it cannot be told from a real numeric answer.
- **L-3.** A legitimate numeral spoken in under 400 ms over QANDEEL's speech is set aside (kept as evidence; the reply
  goes on). Accepted by the Product Owner as a documented finding.
- **L-4.** A reply resumes from the last fully heard 20 ms packet, so it may re-enter mid-word.
- **L-5.** The resume comes about 0.8 – 1.5 s after the sound (existing commit silence and recognizer final).
- **L-6.** For a resumed reply the stored assistant anchor ends early by the length of the suspension (no migration);
  the recorded track is truthful.
- **L-7.** The 800 ms commit can still close a turn while the person pauses mid-thought.
- **L-8.** A held reply keeps generating until the decision; if a phone refuses a `REPLY_RESUME`, the server believes
  the reply plays until its next mark does not arrive.
- **L-9.** The engine's interruption observations are not persisted; in production they are counters only.

L-1 … L-9 with §3.2 and §3.3 are admitted to the backlog as `QAN-BL-VOICE-17` and `QAN-BL-VOICE-18` (§6).

### 4.1 The conversation list moved by itself (found 2026-12-10 during closure preparation; CORRECTED and verified)

**Finding.** While choosing a part of the conversation for a Replay, the Product Owner reported the message list moving
up and down by itself and not answering a drag. Measured with no touch on the screen: twelve captures over 7 s showed
the list at positions up to 124 px apart. The Product Owner's decision of 2026-12-10: correct it inside this task; a
restart is not a correction; no deferral.

**Root cause (established on the phone with an instrumented build, `diag-repro.log`).** The list follows the newest
turn whenever its content height changes while the reader is near the end. A follow moves the list; the virtualized
list then measures its rows again, which changes the content height (13729 / 13862 / 13995 were recorded, back and
forth); that change was taken for the thread growing and was followed again. Entering selection mode lays every row out
again while the reader stands at the newest turn, which starts the loop; each new animated scroll also overrode the
reader's drag. The same ownership fault had a second face: the surface was placed at the "end" of a list whose last
rows were not drawn yet and then stopped, so it sometimes opened in the middle of the conversation (three openings out
of three on the first corrected build, before rule 3 below was completed).

**Correction** (`apps/mobile/src/conversation/ConversationSurface.tsx` only; no redesign, no change to the selection
experience):

1. a follow in progress is applied again only when the content is TALLER than the height it last aimed at;
2. while messages are being chosen nothing is followed, and entering the mode drops a follow still to be applied;
3. opening is itself a follow, placed without animation, and it is over only once the newest turn is on screen;
4. an animated follow that has come to rest is over; if it rested short of the end, the layout does not start it again.

Kept: opening at the newest turn, following a new reply when the reader is near it, following an end that grows again
mid-animation, never pulling a reader away from older turns, the reader's drag ending any follow.

**Verified on the Product Owner's phone** (build `qre02-corr3`, no paid request):

| Check | Result |
|---|---|
| Opens at the newest turn | 4 of 4 openings |
| No movement without touch, in selection mode entered from the newest turn | 12 captures over 9 s: the list identical in all (the only differing pixels are a status-bar icon) |
| Manual scrolling | drags in both directions move the list and it stays where it was left |
| Selection and deselection | 1 → 6 → 1 → 6 messages; the list unchanged 6 s later |
| Partial Replay of the latest call | opened from the six chosen messages and played from 0:00 to its end at 0:39 |
| Stability during background updates | back in the conversation, identical across 12 s of the surface's own polling |

**Not exercised on the phone:** a new message arriving while messages are being chosen, which needs a paid model
request; it is covered by the unit test only. iOS was not run (Task 11).

Evidence: `E:/QANDEEL_REPORTS/QANDEEL-REAL-EXPERIENCE-02/evidence/closure/scroll/` (`t01`-`t12` the defect;
`diag-*.log` the instrumented runs; `w-*` the verification).

## 5. Findings handed to `INTEL-SEMANTIC-REVIEW-01` (not worked on)

Recorded as progress notes under `QAN-BL-INTEL-07` (2026-12-09 and 2026-12-10): no deep knowledge was established in the
real calls (no Readings, gaps or formal questions); the content of a call about new subjects was absorbed by an
unrelated, unnamed historical topic; Live Attention and topic attribution disagreed; the live map stayed static. The
review was not begun.

## 6. Backlog reconciliation (BG-05 / BG-08)

- **Inherited as owner:** none. No item names Task 10 as its owner.
- **Items naming this task as their real-experience acceptance:**
  - `QAN-BL-INTEL-07` — status, owner and CRITICAL classification unchanged; the real-provider validation happened and
    its findings are the two progress notes; it stays a mandatory release blocker.
  - `QAN-BL-MOT-05` — stays `DEFERRED — OWNED` by `LIVE-KNOWLEDGE-MOTION-01`, with the reason recorded: its motion was
    not shown developing in the real calls, because no knowledge formed for it to show.
- **Admitted (BG-06):**
  - `QAN-BL-VOICE-17` (`MEDIUM`, `DEFERRED — OWNED`, Task 11): the reversible interruption on iOS is unexecuted and
    undemonstrated.
  - `QAN-BL-VOICE-18` (`MEDIUM`, `OPEN — UNASSIGNED`): the interruption path's remaining limitations and the missing
    real-device demonstration on Android.
- **Unchanged, each still open:** `QAN-BL-VOICE-10`, `QAN-BL-VOICE-12`, `QAN-BL-VOICE-13`, `QAN-BL-AI-10`,
  `QAN-BL-CI-12`, `QAN-BL-CI-04`.
- **Not admitted, with the reason:** Focus Resolution at `low` is an experimental configuration of the experience stack
  only (the code default stays `medium`); it is a governed setting awaiting the Product Owner's decision, not a deferral.

## 7. Settings and cost

- Providers, personality, quotas and billing: unchanged.
- Paid, at list prices (calculated, not invoiced): natural call 1 about USD 0.21 (OpenAI); Correction Round 01
  validation about USD 0.66 of the 1.50 authorized; natural call 3 about USD 0.39; the confirmation call was not
  calculated (authorized budget USD 0.50; it was shorter than call 3). The reversible interruption and the false-numeric
  correction used no paid call.

## 8. Next

Task 11 — QANDEEL iOS REAL EXPERIENCE (iPhone 11 Pro Max, iOS 27.2.1) follows this task's acceptance and merge, before
`RECOVERY-01`'s final closure and `INTEL-SEMANTIC-REVIEW-01`. It is not started and nothing here authorizes it.
