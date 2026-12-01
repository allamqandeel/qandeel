# QANDEEL REPLAY-RECOVERY-01 — Source-First Personal Replay: Implementation Record v1

**Task (2026-12-01):** `REPLAY-RECOVERY-01` — **DELIVERED — CANDIDATE FOR REVIEW — NOT MERGED — NOT CLOSED.** The first
task of the Product Owner's `RECOVERY-01` roadmap. It is presented on a Draft pull request for ChatGPT's review and the
Product Owner's explicit merge decision. No automatic merge is authorized. Nothing here deploys, hosts or opens a gate.
Next migration: `0210`.

**Its controlled amendment:**
[`QANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0.md)
(CANDIDATE; it binds only when this task's pull request merges). The amendment states the rules. This record gives the
implementation and the evidence.

---

## 1. Position and authority

- **`RECOVERY-01` (Product Owner, 2026-12-01):** 1 `REPLAY` (this task, **active**), 2 `INTEL`, 3 `MAP`, 4 `VOICE`,
  5 `IDENTITY & PREFERENCES` (**not started**), then `QRE-02` (**pending**).
- **`QANDEEL-REAL-EXPERIENCE-01` stays FAILED — NOT ACCEPTED BY THE PRODUCT OWNER.** Its database, original recordings,
  logs and analytical evidence are preserved unchanged (§9). The six-stream investigation was not repeated.
- **Authority:** the REPLAY-RECOVERY-01 brief §1 – §25 with the binding decisions D-01 … D-10; the Product Owner's
  Architectural Clarification (six permanent principles); the investigation's Replay restriction census R-01 … R-28
  (`E:/QANDEEL_REPORTS/QANDEEL-REAL-EXPERIENCE-01/investigation/streams/A-replay-restriction-census.md`, outside the
  repository).
- **Baseline:** `main` `9820c4e9` plus two local documentation commits carried by this pull request: `8bb396fd`, the
  S8B-07 CP2-B post-merge reconciliation, and `cb5d9c79`, which admits `QAN-BL-INTEL-08`. Both are kept as written.

## 2. Alignment with the Architectural Clarification

| Principle | How this task holds it |
|---|---|
| 1. One Replay engine | The one open act `open_my_replay_selection_v1` runs the same frozen create, preview and finalize core (I-06A – I-06C). `0209` forward-replaces seventeen functions in place, each its origin statement plus declared edits (`verify-migration-0209` R00a). No parallel engine, table set or runtime exists. |
| 2. A single source of truth | The conversation's own messages decide what can be selected: its turns, its call turns and their voice sources. Analysis is a separate state on each point. The count and the duration come from the source. |
| 3. Obsolete paths retired | The five step-by-step commands (draft, revise, preview, finalize, reopen) are revoked from every application role (`0209` §7b). Their five routes are removed, and the mobile lifecycle client is deleted. A guard test pins the Replay commands the app may issue. Nothing falls back to a sealed moment, an extra message or a mandatory draft. |
| 4. Backward compatibility without a legacy runtime | Every earlier Replay is read, played, exported and shared through the same reads. A unit-keyed manifest is unchanged (`verify-migration-0209` R08). No data is migrated. An earlier unfinished Replay is viewable by its id but gives no video (amendment B-7). |
| 5. Exact selection | The manifest is exactly the chosen messages (R04, R05; the iOS gate's J-PART-EXACT). It is never extended or shortened, and QANDEEL's reply is never appended. |
| 6. Version and regression control | `0209` is additive and forward-replacing. Every re-anchored test names its previous pin (§6). The full verifier sweep and every suite ran (§7). |

## 3. What changed

Local commits on `replay/replay-recovery-01`, oldest first:

| Commit | Content |
|---|---|
| `beb9e14c` | Migration `0209`, the API and the mobile app: source-first Replay, one open act, the step-by-step lifecycle retired; the re-anchors of §6; the `0209` verifier wired into API CI. |
| `fa194f55` | The iOS Replay gate's journey re-anchored to the one open act. |
| `3889005f` | Overlapping speech no longer refuses a call's whole recording (found by the HONOR proof, §8). |
| `42dfe04d` | The Replay entry stays when its hint cannot be read (D-06). |
| `8dfa76a8` | A Replay's video belongs to the version it is made from (found by the HONOR proof, §8). |
| `59696b4c` | A video can be made from a Replay of written messages alone (found by the HONOR proof, §8). |
| this change | The amendment, this record, the backlog, the locators and the iOS gate's step label (documentation only). |

### 3.1 Database: migration `0209`

- **The source-first manifest.** `replay_source_manifest_versions.personal_source_basis = 'SOURCE_TURNS'`, with
  `replay_source_manifest_items.personal_source_turn_id`. The shape check and a same-row guard allow exactly one of the
  two kinds per manifest. A unit-keyed manifest is unchanged.
- **The analytical state.** `replay_analytical_projection_points.analysis_state` is `OWN`, `HELD` or `ABSENT`, with
  `held_session_position` for a held point.
- **The source universe.** Every message the person sent, except a superseded or cancelled one, and every reply QANDEEL
  completed. A spoken message counts when it was heard: its voice window has a positive length. A written message counts
  when it has text. The order is the order the person saw, and a call is one block in its own turn order.
- **The one act.** `open_my_replay_selection_v1` is a `public` INVOKER wrapper over a `replay_private` definer. The
  `PERSONAL_REPLAY` gate is checked first. It answers `OPENED`, `NOT_AVAILABLE_NOW`, `UNAVAILABLE`,
  `RECORDING_UNAVAILABLE`, `SOURCE_CHANGED` / `CHANGED` or `COMMAND_CONFLICT`. It is all or nothing.
- **The moments read.** `read_my_replay_moments_v2` is v1 plus each moment's analytical state.
- **The seventeen forward replacements** (`database/replay-recovery-0209-substitutions.mjs`):

  | Origin | Functions |
  |---|---|
  | `0101` | `replay_resolve_selection_spec_v1` |
  | `0103` | `build_replay_analytical_projection_v1` |
  | `0169` | `replay_private.read_my_replay_moment_analysis_v1`, `replay_private.prepare_my_replay_preview_v1` |
  | `0183` | `replay_capture_source_manifest_v1`, `replay_private.read_my_replay_moments_v1` |
  | `0195` | `build_replay_render_contract_v1`, `derive_replay_version_truth_currency_v1`, `derive_replay_source_manifest_currency_v1`, `replay_lock_source_manifest_v1`, `replay_resolve_source_windows_v1`, `replay_derive_source_window_binding_v1` |
  | `0202` | `server_read_replay_version_availability_v1` |
  | `0206` | `voice_private.transient_unavailable_reason_v1`, `voice_private.transient_export_layout_v1` |
  | `0207` | `server_complete_transient_media_job_v1` |
  | `0208` | `derive_replay_distribution_required_approvers_v1` |

- **The export layout** (`59696b4c`). A Replay of written messages alone has no recording run. Its export audio is laid
  out on its written paces alone, as silence, and the layout's shape check accepts no run offset when written paces
  exist. Every other refusal of the layout is kept.
- **The retirement (§7b).** `REVOKE ALL` from `PUBLIC`, `anon`, `authenticated` and `service_role` on the ten functions
  of the five commands: the `public` wrapper and the `replay_private` definer of `create_my_replay_draft_v1`,
  `revise_my_replay_draft_v1`, `prepare_my_replay_preview_v1`, `finalize_my_replay_version_v1` and
  `reopen_my_replay_for_revision_v1`. They are kept, not dropped. The grant, not the application's routes, is the
  boundary, because the Data API serves `public` to every signed-in person.

### 3.2 API

`POST /replay/open` replaces the draft, revision, preview, finalize and reopen routes. The moments read uses v2. The route
rate-limit census follows. Every other read is unchanged.

### 3.3 Mobile

- **The entry.** Replay, then Entire or Part, then watch. The entry is drawn as soon as the conversation shows a message.
  The hint has three outcomes, and an unreadable hint keeps the last state and is read again after 2, 5, 15, 30 and 60
  seconds. The count comes from the source. A part is exactly the reader's two ends, in either order. An unconfirmed open
  is retried under the same command id.
- **The player.** It plays what was opened, at once. It holds no command. `replay-lifecycle-api.ts` and the preview limits
  are deleted.
- **Overlapping speech** (`3889005f`). The presentation clock and the COSMOS timeline accept a later turn's window that
  starts first. The run still plays from its file start.
- **The video** (`8dfa76a8`). Closing the player keeps a video, so its creation runs on and its sheet returns when the
  same version opens. Opening any other version ends it: a creation still running is cancelled without a notice, a sheet
  still kept is closed and its copy discarded, and a run that finishes late has its working copy deleted.
- **A video of written messages alone** (`59696b4c`). A Replay with no spoken message has no audio clock. Its video is
  laid out on the written paces alone, on the same neutral stage the player shows.

### 3.4 Continuous integration

- `verify:replay-recovery-01:integration` (`package.json`) runs in API CI after `0208`.
- The iOS Replay gate (`fa194f55`) proves the one open act: J-OPEN-ACTION, J-PART-EXACT, J-OPENS-PART and J-OPENS-WHOLE.
  Its continuous cases are unchanged: C-TIMELINE, C-PLAY-THROUGH, C-SEEK-PLAYING, C-SEEK-HELD, C-SEEK-BEFORE-PLAY and
  IOS-NATIVE-AUDIO.

## 4. The restriction census, disposed

| Id | Restriction (short) | Disposition |
|---|---|---|
| R-01 | The `PERSONAL_REPLAY` gate | **Kept.** It is an entitlement. It is now separated from an unreadable hint. |
| R-02 | An unreadable hint hid the entry | **Removed** (`42dfe04d`). Three outcomes; the last state is kept. |
| R-03 | A hidden entry was never read again | **Removed** (`42dfe04d`). Bounded retries, then every move of the conversation and every menu opening. |
| R-04 | No entry before the first committed unit | **Removed.** The entry comes with the first message. |
| R-05 | Selectable only where committed units prove it | **Removed** as eligibility. The unit proof no longer decides anything. |
| R-06 | The selection universe was committed units | **Replaced** by the source-first universe (`0209`). |
| R-07 | Whole messages only | **Kept** (Semantic Cut Safety). |
| R-08 | One contiguous range | **Kept.** The latest message is now selectable (R-10). |
| R-09 | The count came from committed units | **Removed.** The count comes from the source. |
| R-10 | The open head refused (`OPEN_HEAD`, `MOMENT_NOT_SEALED`) | **Removed** as a condition. Its truth purpose is kept: the open head is never frozen as history, and its point is HELD at the sealed position before it (`verify-migration-0103` P05, re-anchored). |
| R-11 | The "only once the conversation continues" line | **Removed** with R-10. |
| R-12 | No analysis, no Replay (`ANALYSIS_UNAVAILABLE`) | **Replaced** by `ABSENT`: the message plays, and nothing is fabricated. Coverage integrity is kept. |
| R-13 | Semantic Cut Safety | **Kept.** |
| R-14 | A mandatory saved draft before preview | **Removed** as a user stage. The draft, preview and finalized states remain internal records of the one act. |
| R-15 | Approved render contracts only | **Kept.** |
| R-16 | Original audio resolved through a unit | **Re-keyed** to the source turn (`0195` replacements). Every other check is kept. |
| R-17 | The recording must be readable | **Kept.** It is the cause of bound B-1 (§5). |
| R-18 | Transient playback media for the current version only | **Kept.** |
| R-19 | Export: finalized, V2, current, gated; 20-minute parts; pace bounds | **Kept.** The parts are internal (B-4). The pace bound is B-3. The layout's hidden requirement of a recording run is **removed** (`59696b4c`): a Replay of written messages alone is exported as the silence of its paces. |
| R-20 | Video availability and approvers for unit sources only | **Extended** to turn sources (`0202`, `0208` replacements). The creator alone approves their own material. |
| R-21 | Source changed: refused | **Kept** inside the one act (`SOURCE_CHANGED`). |
| R-22 | A moment's analysis read needed a sealed point | **Replaced.** A HELD moment reads the earlier sealed point it names. |
| R-23 | The session-ordered semantic clock | **Not changed.** The semantic pipeline belongs to the `INTEL` recovery task. Replay no longer depends on it for selection. |
| R-24 | Replay during a live conversation deferred | **Narrowed.** An open conversation is replayable. A call in progress and voice commands stay deferred. |
| R-25 | The bounded refusal words | **Kept** as bounded words. `MOMENT_NOT_SEALED` and `ANALYSIS_UNAVAILABLE` are no longer said. |
| R-26 | Owner only | **Kept.** |
| R-27 | Revise and reopen concurrency | **Retired** with the revise and reopen commands. The one act is idempotent by command id. |
| R-28 | iOS calls are never clock-certified | **Unchanged.** A genuine platform limitation, documented separately in §5.1. |

## 5. Product-facing bounds that remain

The amendment's §4 lists them (B-1 … B-7), and `QAN-BL-REPLAY-LIM-02` holds B-1, B-3 and B-6 for the Product Owner's
decision. The evidence:

| Id | Evidence |
|---|---|
| B-1 | `verify-migration-0209` R07: an unreadable original voice answers `RECORDING_UNAVAILABLE` and leaves nothing behind. Readability is `0183`'s (R-17). The phone shows the general "This isn't available right now." |
| B-2 | Call 2 of the experience on the isolated copy: one audio run of 891.5 s for a 919.2 s recording. The saved video's audio track is 891.52 s. |
| B-3 | `0206` `server_request_transient_export_audio_v1` and the mobile export bound text paces at 10 000. |
| B-4 | `0206`: parts of at most 20 minutes, internal. |
| B-5 | `QAN-BL-REPLAY-LIM-01`, unchanged. |
| B-6 | `0169` `list_my_conversation_replays_v1`: the oldest 100. No surface reads it. |
| B-7 | The experience's own Replay `a05313bd` (`PREVIEW_READY`, nine unit items) reads as kept and is viewable by id. It gives no video. |

### 5.1 The platform limitation (R-28)

On iOS a call's speech is never clock-certified, so the RB-2 / S3 placement of its analysis reports `AFTER_END` (the
RB-2 M-2 device proof; `0203`). A Replay of an iOS call is still selected, opened and played in full. Its analysis is
placed at the end of the call, not during it. This task does not change it.

## 6. Declared re-anchors

Each test that asserted a restriction this task removes now asserts the approved behaviour. Each names its previous pin
next to the change. No integrity or security assertion was weakened.

- **Database verifiers:** `verify-migration-0103` (P05: the open head HOLDS and is never frozen), `0150` (the one act's
  40001 handling; the retired commands are no entry point), `0169` (the new surface named exactly; the retired five
  reached by no role), `0175` (the client catalogue), `0183` (the forward-replaced bodies), `0194`, `0195`, `0196` and
  `0207` (`0209` follows `0208`), and `replay-personal-verifier-support.mjs` and `replay-composite-proof-world.mjs`
  (historical scenarios run the same definer as the same person).
- **API specs:** `replay.spec.ts`, `replay-player-proof.spec.ts`, `replay-history-proof.spec.ts`, and the rate-limit census.
- **Mobile tests:** the entry controller and surface, the player controller, player and layout, the composite, the API
  client and scope, the S7-02, S7-04 and S7-05 integration tests, the CP2-A.1 proof monitor and the audio clock.
  `replay-lifecycle-api.test.ts` is deleted with its client. New: `replay-retirement-guard.test.ts`,
  `replay-recovery-01-overlap.test.ts`, `replay-recovery-01-written-video.test.ts`, `s7-04-proof-world-open.test.ts`,
  and new cases in the entry, audio clock and video controller suites.
- **Repository contracts:** `tests/s7-01` … `s7-05`, `s8b-05-live-call` and `s8b-07-cp2a1-continuous-replay`, with
  their fixtures (`tests/fixtures/s7-03-replay-history`, `s7-04-replay-player`).
- **The iOS gate:** `scripts/ios-replay-gate/run-replay-gate.sh` and `.github/workflows/ios-replay-gate.yml`.

## 7. Verification

### 7.1 Local suites

All on this Windows machine, on the final head unless stated.

| Suite | Result |
|---|---|
| API Jest | 356 suites: 8 014 passed, 1 skipped. The API is unchanged since `beb9e14c`, where it ran. |
| Mobile Jest | 339 suites: 4 204 passed, none failed |
| Mobile type check and lint | `tsc --noEmit` clean; ESLint clean on the changed files |
| Database verifiers, CI order, on a fresh PostgreSQL 17 database | 214 PASS. 2 cannot run here (§7.6): one needs Redis, one needs `psql`. |
| `verify-migration-0209` | 17 / 17 scenarios. An in-place revert of the export layout line fails R00a and R09. |
| Media proofs with the pinned ffmpeg 9.0.2 | `prove-0196-media-worker` 23 / 23; `prove-0196-media-service` 15 / 15 |
| Root tests (`node --test tests/*.test.mjs`) | 1 933 / 1 933 |
| Task-closure governance contract | 25 / 25 |

### 7.2 Server proof on the isolated copy

The proof ran against `qre1_rr01`, a copy of the experience database on a dedicated PostgreSQL 17 cluster, with the
experience's own recordings. The original database `qre1` was never written (§9).

| Step | Result |
|---|---|
| Capability | `creationAvailable: true` |
| Open call 2 in one act | `OPENED`, 71 moments, `SELECTED_EXCERPT`. The same command again answered the same Replay and version. |
| The version | `FINALIZED`, current, `VIEWABLE`, contiguous ordinals |
| The moments | 3 `OWN`, 68 `HELD`, all original audio, 37 from the person and 34 from QANDEEL. Every held moment names an earlier sealed point. |
| Moment analysis | `OWN` and `HELD` both `AVAILABLE` |
| The presentation map | one run of 891.5 s |
| The playback media | `READY`, one `audio/mp4` run of 891.5 s; a range read from the middle is byte-identical |
| Video | Creatable and shareable; Public publishing not open. The `DOWNLOAD` and `SHARE_EXTERNALLY` packages were prepared. |
| The source after the proof | 84 turns and 2 calls, unchanged |

Call 2 has 74 call turns. Three QANDEEL replies in it have empty text and no heard window, so the person never saw or
heard them, and they are not content. Call 1 has two more of the same kind.

### 7.3 HONOR (physical Android)

The proof app ran on the HONOR (Android, English) against the isolated stack: the copy `qre1_rr01`, a copy of the
recordings, and no provider key. Every build was this branch's committed head.

| Build | What was proved |
|---|---|
| `42dfe04d` | Call 2 opened from its call record in one act and played at once, in its original voices (24 kHz). A seek while playing and a seek while paused landed where tapped (3:42 of 14:51, then 3:53 after 10 s). Its video was made (893.5 s), saved to the gallery and shared through the Android chooser. The whole conversation opened: 79 moments over 15:20, one mark per moment boundary. |
| `8dfa76a8` | The latest message alone opened as exactly one item, with no reply appended, and played. Its video failed (defect 4). |
| `59696b4c` | The latest message reopened as the same Replay. Its video was made, saved and probed (defect 4). A video sheet stayed with its own version and nowhere else (defect 3). A part of the last two messages, chosen newest first, opened as exactly those two, in order. A part of call 2, chosen by its two ends, opened as exactly its four spoken turns and played to its end. |

The full log, with times, identifiers and bounds only, is in the evidence folder outside the repository.

### 7.4 The brief's §20 matrix

| # | Case | Result | Evidence |
|---|---|---|---|
| 1 | The latest message | PASS | HONOR: one item, nothing appended, plays. R04. |
| 2 | A single message | PASS | The same journey. R04. |
| 3 | The entire conversation | PASS | HONOR: 79 moments, 15:20, plays. R02, R03. |
| 4 | Part of the conversation | PASS | HONOR: the last two messages, chosen newest first, exactly in order. R04. |
| 5 | An entire call | PASS | HONOR and the server proof: call 2 in one act, 71 moments, original voices. |
| 6 | Part of a call | PASS | HONOR: four spoken turns, exactly, played to the end. R05. |
| 7 | Written and spoken mixed | PASS | HONOR: the whole conversation holds 77 spoken and 2 written moments. R01. |
| 8 | An open conversation | PASS | The conversation was never closed; its latest message replays at once. R03. |
| 9 | Analysis pending | PASS | Call 2: 68 HELD moments play. R03. |
| 10 | A semantic refusal | PASS | Call 2's analysis stopped at a parked refusal (`QAN-BL-INTEL-05`); every later moment is HELD and plays. |
| 11 | The historical map stopped evolving | PASS | A HELD moment shows the latest sealed analysis before it, never hindsight: the server proof and R03. Not looked at on the phone, because it is content. |
| 12 | A temporary capability failure | PASS | Mobile Jest: an unreadable hint keeps the entry and is read again. No fault was induced on the phone. |
| 13 | Repeated creation | PASS | HONOR: the same unchanged source answered the same Replay three times. R06. |
| 14 | A long Replay | PASS | HONOR: call 2, 14:51, played, sought and made into an 893.5 s video. |
| 15 | Save and reopen | PASS | A Replay is kept when it opens. Reopening answers it, with its video sheet. |
| 16 | A video from the new Replay | PASS | HONOR: call 2 (893.5 s) and a written-only Replay (6.4 s), saved; Share opened the chooser. |
| 17 | Historical topic names | PASS | `0208` unchanged and its verifier passes. Not looked at on the phone, because they are content. |
| 18 | The original saved Replay, no regression | PASS, with B-7 | `a05313bd` reads as kept and is viewable by id. It gives no video (B-7). R08. |
| 19 | Arabic and English | English PASS; Arabic NOT TESTED on HONOR | The phone runs in English, and its language was not changed. Arabic runs in the iOS gate's Arabic cell after the push, and in Mobile Jest. |
| 20 | Responsive devices | HONOR PASS; iOS NOT YET RUN | One Android size here. The iOS gate's three cells, including a small iPhone, run after the push. |

### 7.5 iOS simulator

The iOS Replay gate runs in CI on the pushed head, in three cells: iPhone 17 in English, iPhone 17 in Arabic, and a small
iPhone in English. It cannot run on this Windows machine. Its results are recorded on the pull request, and they are not
claimed here. Physical iPhone acceptance remains a separate requirement before production launch.

### 7.6 Results limited by this machine

Three database steps cannot run on this Windows machine. They are not product failures, and API CI runs them:
`verify:runtime-event-publisher-startup-recovery` and `verify:post-response-dispatch` need Redis, and
`verify:supabase-default-privilege-drift` needs `psql`. The two media proofs, `prove:s8b-07-media-worker` and
`prove:s8b-07-media-service`, ran locally with the pinned ffmpeg 9.0.2 and passed.

## 8. Defects the proof found, fixed in this task

1. **Overlapping speech refused the whole recording** (`3889005f`). Call 2 opened in one act but played nothing. Where two
   voices overlap, a later turn's window can start first; call 2 has four such places. Three phone-side rules assumed
   rising order. They now accept any order inside a run, and every other refusal is kept.
2. **An unreadable hint hid the entry for the rest of the session** (`42dfe04d`; the investigation's P6). D-06 is
   implemented as the amendment's RR-6.
3. **A video sheet stayed over the next Replay** (`8dfa76a8`). After a video was made, saved and shared from call 2, Back
   closed the player with the sheet still open. The whole-conversation Replay then opened under that sheet, and its
   pause control could not be reached. The video controller kept a finished sheet whatever version the player showed
   next. The defect came from S8B-07 CP2-B. Proof on `59696b4c`: Back closed the player over a finished sheet; reopening
   the same Replay brought the sheet back; the whole conversation then opened with no sheet; and the first Replay, opened
   again, offered Create video afresh. The copy saved to the gallery stayed.
4. **A Replay of written messages alone offered a video it could not make** (`59696b4c`). The latest message, opened
   alone, offered Create video, which then answered "not available". The phone had no audio clock to lay the video on,
   and the server's export layout refused a Replay with no recording run. Before this task every Replay was built from
   analysed units, so in practice none was of written messages alone; the source-first selection made it common. Both
   halves are fixed, and `verify-migration-0209` R09 now requests the export audio of such a Replay. An in-place revert
   of the layout line fails R00a and R09. Proof on `59696b4c`: the latest message's Replay made a 6.4 s video. Its
   audio track is 4.395 s of silence at 48 kHz, laid out by the server with no run and one 4 390 ms part.

## 9. Preservation and privacy

- **The original experience database** `qre1` was never written. The proof used the isolated copy `qre1_rr01`.
  After the proof, the metadata fingerprint of `qre1` is identical to the one taken before: 415 tables, 6 116 rows and
  1 503 function definitions, by count and digest. The two service roles the stack used are back to no login and no
  password. The experience's own recordings (179 files) are unchanged; the proof used a copy.
- **No content was viewed.** Every check used identifiers, bounds, times, counts and states. No screenshot of content was
  taken. Personal evidence stays outside the repository in `E:/QANDEEL_REPORTS/REPLAY-RECOVERY-01/`.
- **The phone:** the proof app is a separate package (`com.qandeel.mobile.rr01`) installed beside the experience app,
  which was not touched. Do Not Disturb was not changed, and microphone requests were declined.
- **No credentials or tokens** appear in any report.

## 10. Observations

- **An empty thread after reinstalling.** On the first launch after installing a new build, the conversation once showed
  no messages for more than two minutes. A force-stop and relaunch restored it, and it did not recur. It is outside Replay
  and is recorded only.
- **Nested windows (D-05.5).** Where a short turn sits inside a longer reply's window, the latest-started window is the
  current one, as D-05.5 states. Both voices play.

## 11. Preserved blockers (brief §23)

Unchanged by this task: `QAN-BL-INTEL-05`; `QAN-BL-INTEL-07` / `INTEL-SEMANTIC-REVIEW-01`; H-3; O-2;
`QAN-BL-INTEL-08` (Issue #421); `QAN-BL-AI-01`; `QAN-BL-VOICE-10`; `HONOR-CORR-01` (suspended); the remaining S8A and
S8B obligations; and Stage 9.

## 12. Backlog (BG-05, BG-06, BG-08, BG-09)

- **Inherited at kickoff (BG-05): none.** No open item names this task as its owner.
- **Admitted (BG-06 / BG-08):** `QAN-BL-REPLAY-LIM-02`, the three bounds kept for the Product Owner's review. Owner
  S8B-07, `MEDIUM`, `DEFERRED — OWNED`.
- **Unchanged:** `QAN-BL-REPLAY-LIM-01`, `QAN-BL-REPLAY-S9-01`, `QAN-BL-REPLAY-ERASE-01`, `QAN-BL-CI-06`,
  `QAN-BL-VIS-02`.
- **Index:** 124 items; 63 / 5 / 19 / 37 by status; 69 / 50 / 5 by severity.
- **BG-09:** this record and the amendment carry candidate banners. On the Product Owner's merge authorization, the
  closing change in this same pull request moves both to their final states.

## 13. Deliberately not done

- Shared and Public Replay are not changed.
- Replaying a call while it is in progress, and voice commands, stay deferred.
- No surface lists a person's Replays (B-6, B-7).
- B-1's general wording is not changed. New wording needs the Copy Gate.
- No `INTEL`, `MAP`, `VOICE` or `IDENTITY & PREFERENCES` work.
- No deployment, hosting change or opened gate.
- **Physical iPhone acceptance remains a separate mandatory requirement before production launch.**
