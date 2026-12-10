# QANDEEL RECOVERY-01 Task 10 — `QANDEEL-REAL-EXPERIENCE-02`: Consolidated Implementation Record v1

**Status (closure preparation, 2026-12-10):** `CLOSURE PREPARED / READY FOR PO ACCEPTANCE AND MERGE DECISION — LOCAL AND
UNCOMMITTED ON BRANCH qre/qandeel-real-experience-02 (BASE 1d3e28c0) — NOT PUSHED, NO PULL REQUEST, NO CI RUN, NOT MERGED,
NOT DEPLOYED — iOS TESTS OF THIS TASK NOT EXECUTED — REAL-DEVICE RESUMPTION NOT DEMONSTRATED — TASK 11 NOT STARTED`.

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

- **Every iOS test of this task.** `CoreRulesTests.swift` (the two `reopen` tests) and the Swift changes
  (`ReplyLedger.swift`, `CallEngineCore.swift`, `QandeelVoiceCallModule.swift`) were **not compiled and not run**: no
  Swift toolchain exists on the development machine, they run only in CI, and no push was authorized. The iOS World gate
  and the iOS Targeted Gate were not run on this branch.
- No CI of any kind ran on this branch.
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
