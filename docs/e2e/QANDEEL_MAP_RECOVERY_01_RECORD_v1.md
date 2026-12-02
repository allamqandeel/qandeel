# QANDEEL MAP-RECOVERY-01 — Living Knowledge Map & Historical Replay Fidelity: Implementation Record v1

**Task (2026-12-02):** `MAP-RECOVERY-01` — **DELIVERED AS ONE PULL REQUEST — CANDIDATE FOR REVIEW — NOT MERGED — NOT
CLOSED.** The third task of the Product Owner's `RECOVERY-01` roadmap. One pull request, kept unmerged until the Product
Owner explicitly authorizes the merge. Nothing here deploys, hosts or opens a gate, and nothing here declares
`QANDEEL-REAL-EXPERIENCE-02` acceptance or production readiness: every proof is synthetic. The Product Owner's **Final
Correction & Completion Authorization** (2026-12-02) added one consolidated correction round in the same pull request
(§11 – §16): one forward migration `0211` and one additive owner-scoped read; no merge authorization.

**Its controlled amendment:**
[`QANDEEL_MAP_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_MAP_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0.md)
(CANDIDATE; it binds only when this task's pull request merges). The amendment states the rules (R-1 – R-6); this record
gives the implementation and the evidence.

---

## 1. Position and authority

- **`RECOVERY-01`:** 1 REPLAY — `REPLAY-RECOVERY-01`, **merged** through PR #422 as `2dd88a2d` (2026-12-02T02:29Z);
  2 INTEL — `INTEL-RECOVERY-01`, **merged** through PR #423 as `82344540` (2026-12-02T12:40Z) under the Product Owner's
  scoped exception EX-5 (§9); 3 MAP — this task, **active**; 4 VOICE, 5 IDENTITY & PREFERENCES — not started;
  6 `QANDEEL-REAL-EXPERIENCE-02` — pending.
- **Authority:** the Product Owner's "MAP-RECOVERY-01 — Living Knowledge Map & Historical Replay Fidelity" execution
  authorization (2026-12-02): one task, one pull request, Groups A (M1, M2), B (M3, M4), C (M5).
- **`QANDEEL-REAL-EXPERIENCE-01` stays FAILED — NOT ACCEPTED BY THE PRODUCT OWNER.** No private QRE conversation content,
  recording or database was read; no paid provider call was made. The QRE-01 investigation
  (`E:/QANDEEL_REPORTS/QANDEEL-REAL-EXPERIENCE-01/investigation/`, outside the repository; P13 – P15) was the starting
  evidence.
- **Baseline:** `main` `82344540`; branch `map/map-recovery-01`.

## 2. Group A — interaction stability

### 2.1 M1 — zoom and focal anchoring (QRE-01 P13 C-4a, C-5)

**Cause (from the code, confirmed by tests before the fix).** §18's centring needs a target the pinch "names". The pinch
path took it from `soleHit` over the stage's hit circles: 26 pt at THREAD, while a Thread's drawn nebula is 300 / 420 pt
and its name about 20 pt below its core. A pinch 40 – 80 pt from a core, on its halo or on its name, had no target and
fell back to the finger-anchored step, which leaves the topic where the fingers were — off the usable centre, often off
the glass after two steps. The tap path already re-aims a name tap (`labelBodyAt`); the pinch path never had. The
«all my topics» (CURRENT) mode had no centring at all (C-5).

**Correction (amendment R-1).** `pinchTarget` (owner-core): core, then the named topic (`labelBodyAt` at the pinch's end,
passed through `onPinchEnd`), then the one body whose drawn light covers the fingers (`lightReachOf`, from the stage's own
nebula and fibre sizes; the drawing is byte-identical). The Personal owner uses it; the CURRENT field owner gains it
through an optional `centring` option. Shared and Public pass nothing and are unchanged.

**Preserved:** focal tracking, the Android one-finger update ignored, pan not competing with a pinch, magnification
presentation-only, one canonical step at release, double-tap, Back, Overview, every §18 rule.

**Tests:** `cosmos-personal-centring.test.ts` (offsets 40 / 54 / 70 / 80 pt, a name beyond the light, a core winning over
a name, beyond every light unchanged, the reach values) 20 / 20; with `soleHit` restored, 5 fail.
`personal-current-owner.test.ts` (CURRENT: three offsets centred, no aim ×8 about the fingers, MID → NEAR focusing the
named topic) 10 / 10; without the option, 4 fail.

**A suspected device defect that was not one (recorded so the evidence reads truthfully).** On the emulator a pinch
aimed "80 pt beside Sara" centred another topic; it was first attributed to the light being measured on the pinch's
magnified camera, `pinchTarget` was changed and the APK rebuilt. That was wrong: `CosmosWorldView.onPinchEnd` already brings the
released camera back to the rung's own scale about the fingers before `step`, and the screen coordinates had been read
from a stale framing — a step out keeps the whole world framed on the topic just left, so the topic actually under the
fingers (about 80 pt away) was the one centred. The change was reverted before commit; the rebuilt APK (`r2`) carried it,
but on this path it computes exactly what the committed code computes (the camera it receives is already at rest). Every
device check after it re-measured the framing first (§7).

### 2.2 M2 — a stable map during live updates (QRE-01 P13 C-4b, P14 (iii))

**Causes.** (a) In FOLLOW_LIVE the viewpoint is the Live Head: every message moved it, every rung became NOT_FETCHED, and
the stage drew LOADING — the world blinked out on every message. (b) The cache drops every open-head disclosure of the
Session when a newer revision lands at any depth; the deeper rungs were asked only once per viewpoint, so a dropped rung
stayed blank until the viewpoint changed. (c) **Newly found:** nothing re-read the open head when QANDEEL's analysis of
the latest message landed at an unchanged Live Head, so a topic it had just established stayed off the map for a whole
exchange.

**Correction (amendment R-2).** The Personal owner carries each rung's last held disclosure while its new read is on its
way (same Session, same or earlier position, never after a refusal; presentation only — `inspect` reads fresh contexts
only); a held-then-lost rung is asked once more (owner for the other rungs, `LivingAnalysisMap` for the viewpoint's own
depth); a Live Focus transition at an unchanged Live Head re-reads the open head (never a sealed position).

**Tests:** `map-recovery-01-live-map.test.tsx` 8 / 8 over the production runtime with a fixture server whose answers can
be held back: carry then the new topic, the camera unchanged; the inspected topic kept and nothing inspected from the
carried drawing; a pinch centred during the wait; eviction re-ask (exactly one read per lost rung); an earlier position
never carries a later one; a refused read draws nothing; the Live Focus re-read; a pinned sealed position not re-read.
With `main`'s owner and composition, 5 fail and the 3 invariants pass.

## 3. Group B — current knowledge fidelity

### 3.1 M3 — sources → analysis → durable knowledge → projection → map (traced; no INTEL change)

| Link | Finding |
|---|---|
| Thread formation and names (`0210`) | Served by the V2 projection and the current world with the 0210 precedence; the name is the current one (not bounded by TC). Correct. |
| Relations ledger (`conversation_thread_semantic_relations`, `0210`) | Its only consumer is the focus judgement (by INTEL-RECOVERY-01's design). The historical projection does not disclose relations, and the server-only reader `server_read_thread_relations_v1` (positioned, no hindsight) is closed to every client role by `0210`'s own guard; neither the map nor Replay can draw them. COSMOS's approved relation strand (the Public world's `ties`) could be reused with no new artwork, but the accepted Personal rule is "no free relations". Exposing them needs a projection disclosure, the wire, the decoder, that rule lifted and Copy Gate rows — outside this task's authorization. Admitted as `QAN-BL-VIS-03` (§8), OPEN for the Product Owner's decision; the full account is in that item. |
| Map bodies | THREAD, READING and EMERGING_FOCUS only (`MAP_OBJECT_FAMILIES`); memories, claims and the rest are deliberately not bodies (PERSONAL-DETAIL-01, `QAN-BL-NAV-04`). Unchanged. |
| Live refresh | Defect (c) of §2.2 — a projection/refresh defect, not an intelligence gap. Fixed. |
| QRE-01's "one name" | An intelligence-generation result (the analysis stalled: P1 / P9, Live Head stuck at SP 11), fixed in INTEL-RECOVERY-01; not reopened. |

Nothing is fabricated: every drawn fact is a disclosed one.

### 3.2 M4 — naming and rename propagation (QRE-01 P15)

**Gaps found:** (1) a rename in the CURRENT mode re-read only the current world, so the conversation's map kept the old
name; (2) a name is current, not positional, so disclosures held at other positions kept the old name until evicted;
(3) the hint for QANDEEL's own name, and its switch to the person's name, had no mobile test. The conversation title
(`0197`) and the topic alias (`0198`) are distinct seams and ledgers; one never renames the other (by construction).

**Correction (amendment R-3).** One `aliasThenPropagate` in `LivingAnalysisMap` for both modes: every rung of the
viewpoint and the inspected read re-read, `ProjectionCoordinator.forgetOtherPositions` (cache
`forgetOtherPositions`, in-flight epochs of other positions retired), the current world re-read. Through the ONE alias
seam; no new registry.

**Acceptance checks** (`map-recovery-01-names.test.tsx` 5 / 5; with `main`'s composition the two propagation checks
fail): QANDEEL's name said as «اسم اقترحه قنديل» / "Suggested by QANDEEL" (ar and en); after a rename the person's name
wins and is said as theirs, on every rung; a rename in «all my topics» reaches this conversation's map with no other
trigger; a rename reaches a position the map already held; a refused rename changes nothing; the other topic is
untouched; restart persistence is the server's (the alias ledger), and the client keeps no name of its own.

## 4. Group C — historical Replay and exported-video fidelity (M5)

### 4.1 Classification of the Product Owner's observation (one topic title through an 893.5 s video)

- **A — the original analysis stalled — the most probable cause for that recording**, from the QRE-01 investigation
  evidence already held (one Thread; the Live Head stalled at SP 11; most moments HELD at the same sealed position, so
  the same stage). The original recording was **not re-inspected** (no new access was authorized); confirming it needs
  the Product Owner's permission to read that Replay's moment states (`analysisState` / `analysisTc` per moment) and its
  Thread list — no message content.
- **B — projection omission:** not found (§3.1; the synthetic multi-topic Replay discloses every topic at its moment).
- **C — the renderer suppresses names: independently demonstrated and corrected.** The Replay camera plan reacted only
  to a new topic and a new Reading, then held its close-up. A rename was never on screen at its position (the camera
  stayed on another topic until the closing overview) and a return to an earlier topic was never represented. The
  player and the video share the plan, so both showed it.
- **D — the export freezes or mis-samples:** not found — the video's frames equal the player's, pixel for pixel, at every
  sampled position and in any seek order (§4.3).
- **E:** none other demonstrated.

### 4.2 Correction (amendment R-4)

`camera-plan/v1.1`: an `APPROACH_TOPIC` on a step that renames a topic or reopens it (its historical lifecycle became
`ESTABLISHED_REOPENED`), unless already aimed there or revealed there by that step. The stage carries the historical
`reopened` marks; the Replay's live focus is not read (the S7-03 guard holds). No other rule changes.

### 4.3 Evidence (`replay-export/__tests__/map-recovery-01-replay-fidelity.test.tsx`; synthetic only)

The synthetic histories are the server's exact Replay wire (`replay-export/__fixtures__/map-recovery-01-replay-wire.ts`,
shaped as the S7-03 capture), decoded by the production client and drawn by the production chain
(`replayMomentScenes` → timeline → camera plan → `replayFramePlan` → the app's element tree and the export's executor, on
CanvasKit at 720 × 1280).

| Check | Result |
|---|---|
| Every moment's stage is the analysis it shows (OWN / HELD / ABSENT), its topics and names as they stood then; the rename never backwards; Readings only from their positions; the ABSENT interval empty | PASS |
| The camera represents each event at its position: A at 2, B at 4, the return to A at 6, A developing at 7, the connection on B at 9, the rename at 10, the three-topic frame at 12, the closing overview | PASS (on `main`'s plan: the return and rename shots are missing — FAIL) |
| The frame draws the event's topic by name inside the frame at rest in each message; every 250 ms of the Replay, nothing drawn exceeds what that moment knew | PASS |
| Source first: no moment's analysis before its own message begins; the ABSENT message plays, drawn as nothing | PASS |
| Player / export parity at six positions (a reveal mix, B, the return, the connection, the renamed A, the three-topic frame): 0 differing pixels; the same frames re-drawn in a backward / forward seek order and in sequence: 0 | PASS |
| Single-topic control: one title on every frame, always that topic's | PASS |
| Long, 893.5 s, analysis stalled after the first topic (cause A reproduced): 26 865 export frames, one title throughout — the truth | PASS |
| Long, 893.5 s, analysis kept up: three titles, each first seen within its establishing message's window, never before | PASS |

The rendered frames, the MP4 encoded from the export's own frames and the per-position inspection are in §7.

## 5. Re-anchored contracts (declared)

- `tests/s7-03-replay-composite-visual-proof-contract.test.mjs` and `tests/s7-04-replay-player-navigation-contract.test.mjs`:
  the frozen pin of `LivingAnalysisMap.tsx` re-anchored (M2, M4; no Replay surface mounts or reads that composition).
  Previous pin `5fa7dfde`.
- `tests/thread-lifecycle-cross-session-continuity-contract.test.mjs`: the Replay COSMOS history
  (`replay-cosmos/history.ts`) and the synthetic Replay wire (`replay-export/__fixtures__/map-recovery-01-replay-wire.ts`)
  join the Replay-history files that may spell the exact quoted T-03C state-at-TC names, as S7-03 and S7-04 did for theirs
  (R-4 reads that decoded state). Every other lifecycle word stays forbidden there, and comments were reworded rather than
  excepted.
- No assertion was weakened; the S7-03 "nothing live enters" rule stays as written (R-4 does not read the live focus).

## 6. Verification (local)

Final runs, on the source to be committed:

| Suite | Result |
|---|---|
| Wide mobile regression: `cosmos`, `integration`, `map`, `projection`, `living-analysis`, the six Replay folders (`replay-cosmos`, `replay-export`, `replay-video`, `replay-composite`, `original-audio`, `replay-player`), `shared-world`, `public-world` | 154 / 154 suites; 1 642 tests pass. 2 skipped: the frame writers, which run only with `MAP_RECOVERY_FRAMES_OUT` (§7.2) |
| The suites this task added or extended (inside the row above) | 51 / 51: centring 20, CURRENT 10, live map 8, names 5, Replay fidelity 8; and the 2 frame writers, run on their own |
| Every root contract except the mirror suite (136 files) | 1 898 / 1 898 |
| `npm run test:task-closure-governance-contract` | 25 / 25 |
| The forward-safety mirror suite | 35 / 35 |
| TypeScript (`tsc --noEmit` against the worktree's `@qandeel/runtime`) | 0 errors |
| ESLint on the 20 changed mobile source files | 0 problems |

### 6.1 What failed along the way, and why

- `thread-lifecycle-cross-session-continuity-contract` failed once, because the new Replay code spelled the T-03C state
  names. It is now fixed by the declared re-anchor of §5.
- The forward-safety mirror suite failed on that same contract while running it inside its mirror.
- During the APK build, twelve root contracts failed because the build temporarily replaces the Product entry and
  generates `apps/mobile/android`. The build script restores both; rerun afterwards, they pass.

## 7. Device and video evidence

Evidence is kept outside the repository, in `E:/QANDEEL_REPORTS/MAP-RECOVERY-01/`. The emulator and the HONOR zoom
runs used the E-2 **synthetic** acceptance build (`com.qandeel.mobile.e2`; fixture data, not the real backend). The HONOR
live, persistence and Replay runs used a proof build over the real API and a disposable database (§7.3).

### 7.1 Android emulator (`QANDEEL_API36`, Android 16, x86_64)

- **Build.** `emu/apk/mr01-e2-x86_64.apk`, sha256 `df657381…`. It was built from this task's mobile source; the only later
  source edits are comment rewording (§5).
- **Sizes.** Standard 1080 × 2400 px at 420 dpi (411 × 914 dp); narrow 945 × 2100 px (360 × 800 dp).
- **Harness.** Real two-pointer pinches were injected through the system input manager, and every tap was guarded.
- **Results.** `emu/run/results.tsv` holds 16 PASS, 1 NOT TESTED, 1 INFO, 1 FAIL withdrawn by a CORRECTION.

| Check | Result |
|---|---|
| M1: a pinch 73 dp below a topic's core (under its name, in its light) centres it | PASS |
| M1: a pinch 80 dp beside a topic's core centres it (fresh framing) | PASS |
| M1: a pinch about 86 dp from the two nearest cores names nothing; the step stays about the fingers («Nothing in this region · Go to the nearest», as accepted) | PASS |
| M1: «All my topics now» — a pinch 60 dp beside a topic's core centres it (no centring before, C-5) | PASS |
| M1: a pinch 41 dp from an unnamed topic's core centres that topic | INFO — verified against the re-captured framing |
| M1: the withdrawn FAIL | not a defect (§2.1): the framing had been read before a step out |
| M4: rename in this conversation's map: hint "From your words", then "Your name for it"; every depth shows the name; the inspected topic is kept | PASS |
| M4: that rename reaches «All my topics now», and a rename made there reaches this conversation's map | PASS / PASS |
| M4: an earlier position (moment 20) shows the current names | PASS |
| Arabic map; Arabic rename: «من كلامك», then «اسم من اختيارك» (`adb` types Latin letters only, so the name typed is Latin); the name reaches «كل موضوعاتي الآن» | PASS |
| Narrow 360 × 800 dp, Arabic: the map (3 of 7 names, edge rule as accepted); the name editor, «حفظ» and «إلغاء» above the keyboard; save | PASS |
| Shared (Family Weekend) and Public: FAR → MID by a real pinch, about the fingers, unchanged | PASS / PASS |
| M2 (live updates) | NOT TESTED on device: the E-2 build has no live driver. M2 rests on its 8 tests over the production runtime (§2.2) |

- **Physical HONOR:** see §7.3.
- **Physical iPhone:** NOT TESTED; no iPhone was attached. iOS is covered by the iOS Targeted and World Gates on the PR.
- **The QANDEEL-REAL-EXPERIENCE-01 conversation:** not used.

### 7.2 Exported video and its frames (M5)

- **Source.** The frames are the export executor's own frames (`drawReplayWireFrame`, 720 × 1280), written by the fidelity
  test with `MAP_RECOVERY_FRAMES_OUT`. They were encoded with ffmpeg, which played no part in drawing them.
- **Multi-topic video.** `m5/mr01-multi-topic.mp4` (sha256 `4646fb93…`, 114 s) samples every 6th frame at 5 fps, so the
  video plays in real time; per-frame truth is in `m5/multi-topic/index.csv`.
- **Long cases.** `m5/mr01-long-stalled-sampled-10s.mp4` (`a4e3f657…`) and `m5/mr01-long-healthy-sampled-10s.mp4`
  (`a4d2082c…`) each sample one frame every 10 s across the 893.5 s.

| Video time | Truth at that moment | Seen in the frame |
|---|---|---|
| 9.8 s | A established (QANDEEL's name) | «Work and my manager» |
| 27.2 s | B established | «عائلتي» |
| 42.8 – 48 s | the return to A | the camera goes back to A; «Work and my manager», whole, at rest |
| 68.6 s | the connection on B | «عائلتي» |
| 76 – 82 s | A renamed by the person | «My job», whole, at rest; never before 76 s |
| 90.6 – 113.8 s | C established; all three known | «My job», «السفر 2026», «عائلتي», whole, at rest |
| long stalled, 20 – 890 s | only A was ever analysed | «Work and my manager» on every sampled frame |
| long healthy | A at 2, B at 26, the three at 52 | A from 20 s, B from 290 s, all three from 580 s |

**INFO.** While the camera flies between shots, a name travels with the world and can be cut by the frame's edge (42.8 s,
76.0 s, 90.6 s). Within the same message, at rest, every name is whole. This is the accepted flight; R-4 changes only
when a shot happens.

### 7.3 Physical HONOR (ALI-NX1, 1200 × 2652 px, 520 dpi), 2026-12-02

- **Builds.** `honor/apk/mr01-e2-arm64.apk` (sha256 `d1b14872…`; the E-2 synthetic build, arm64) for M1.
  `honor/apk/mr01honor-proof.apk` (`com.qandeel.mobile.mr01honor`, sha256 `a4f58507…`) for M2, persistence, M4 and M5. It is
  the production `createIntegrationRuntime` over the real API (`apps/api/dist`), a local Replay pool and a disposable
  database (`mr01_honor`). It derives from the INTEL-LIVE-01 HONOR harness.
- **Providers.** FAKE only: the speech recognizer is scripted, so room sound never becomes words, and no paid provider
  was called. A control route sends a scripted topic line in the next turn. Topic lines: «العمل…» → «العمل والمدير»,
  «العائلة…» → «عائلتي», «السفر…» → «السفر 2026» (RELATED to the family topic). Every other turn is a numbered filler.
- **Harness defects fixed (not product defects).**
  - The harness's database shim passed the 0210 writer's relations as a PostgreSQL array instead of JSON.
  - Room noise ended turns early, so a topic line could share a turn with a filler. A scripted line now answers the
    next three turns.
- **Guards.** Every tap was guarded: app focus before and after; the top band only in a notification-quiet window; nothing
  at y > 2420 px. No PIN was entered and no system setting was changed. The QANDEEL-REAL-EXPERIENCE-01 conversation was not
  used.
- **Database switch.** Video creation was offered only after `REPLAY_AUDIO_DISTRIBUTION` was enabled on the disposable
  database, through the operator switch, as the QRE-01 harness had done.

| Check | Result |
|---|---|
| M1: a pinch 62 dp from a topic's core, under its name, centres it at THREADS | PASS |
| M1: a pinch 75 dp from a topic's core, in its halo, centres it | PASS |
| M1: a pinch beyond every topic's light names nothing («Nothing in this region.»); the step stays about the fingers | PASS |
| M1: «All my topics now», a pinch 60 dp from a topic's core centres it | PASS |
| M1: a narrow 120 px spread is read by the phone as a tap, not a pinch | INFO (input, not the map) |
| M2: during a call, B is established while A is inspected at THREADS: 11 samples over about 36 s; the rung, the inspected topic and the camera are unchanged | PASS |
| M2: during a call, C is established and the RELATED relation is written (position 69) while the whole world is open: 10 samples over about 2.5 min, all stable. The relation is not drawn (`QAN-BL-VIS-03`) | PASS |
| Persistence: after a server restart and an app relaunch, A «العمل والمدير» at THREADS | PASS |
| Persistence: after the call ends, a force-stop and a relaunch, the map draws all three topics. B shows the person's name «بيت أهلي» with «اسم من اختيارك». C «السفر 2026» and A «العمل والمدير» show «اسم اقترحه قنديل». «كل موضوعاتي الآن» shows the same | PASS |
| M4: QANDEEL's name is shown with «اسم اقترحه قنديل» | PASS |
| M4: B's rename was sent through the API's own route, `PATCH /conversation/threads/:id/alias`, the same request the app sends. After the call, the sheet's rename row sits in the guarded bottom band. The in-app rename passed on the emulator (§7.1) | INFO |
| M5: whole-conversation Replay (6:39) played. 0:00, an empty world. 0:45, A «العمل والمدير». From about 1:46 the camera stays on B «عائلتي»: the conversation there holds only filler lines, so no new topic appears and the camera holds by the plan. C arrives and the camera reframes to all three; 6:39, A, B and C, each named. **CORRECTED (§12):** the first hand-off said C arrived at 5:53; the exported video's own frames place it between 4:30 (B alone) and 4:50 (all three) | PASS |
| M5: B keeps QANDEEL's «عائلتي» in Replay. The person's «بيت أهلي» came after this conversation, so 0209 does not show it here; the current map does | PASS |
| M5: video export on the phone (6 attempts). Each time the API prepared the DOWNLOAD package and the pool served the export audio. Once, «جارٍ إنشاء الفيديو… 0%» showed. Each attempt then returned to «إنشاء فيديو» with no file, and logcat shows no video encoder starting. The cause is not isolated, and it is not established whether this predates the task | NOT VERIFIED |
| Shared and Public on the phone | NOT TESTED: the switcher sits in the guarded bottom band |

**Observations (INFO, outside this task, reported to the Product Owner).**
- During a call, the topic sheet's last row («تسمية الموضوع») sits half under the call box.
- A tap on that row's visible edge opened a numeric system keypad with no focused editor.

**Exported video.** The frames of the exported video are verified through the export executor (§7.2), not on this phone.

## 8. Backlog reconciliation (BG-05 / BG-08)

- **Inherited (BG-05):** no backlog item names `MAP-RECOVERY-01` as its owner. `QAN-BL-INTEL-07`'s completion note says
  "rendering relations is `MAP-RECOVERY`'s"; disposition below.
- **Admitted:** `QAN-BL-VIS-03` (topic relations are not drawn on the map or in Replay; `OPEN — UNASSIGNED`, the Product
  Owner's decision) and `QAN-BL-CI-07` (the EX-5 merge-time obligations of PR #423; `DEFERRED — OWNED` by Stage 9's
  release-readiness gate). Also `QAN-BL-REPLAY-EXPORT-01` (`HIGH`, `OPEN — UNASSIGNED`): video creation on the HONOR
  proof build returned without a file; the cause is not established (§7.3).
- **Unchanged:** `QAN-BL-VIS-02`, `QAN-BL-NAV-04`, `QAN-BL-CI-04`, `QAN-BL-CI-06`, every release blocker.

## 9. Reconciliation of `REPLAY-RECOVERY-01` (PR #422) and `INTEL-RECOVERY-01` (PR #423)

- PR #422 merged as `2dd88a2d` (2026-12-02T02:29Z); its controlled amendment is in force.
- PR #423 merged as `82344540` (2026-12-02T12:40Z), head `c2226e36`, on the Product Owner's merge authorization
  (https://github.com/allamqandeel/qandeel/pull/423#issuecomment-7345700707): engineering integration only, not production
  launch. Its controlled amendment is in force. CI at merge: Mobile CI, iOS Targeted Gate (ITG-02, -07, -08) and iOS
  World Gate (three devices) SUCCESS; API CI FAILURE under the scoped **EX-5** (the L2 `M1_SHIPPED` overlap assertion in
  `database/prove-0196-first-audio-isolation.mjs` only; the later L2 checks NOT TESTED, not PASS; the CALL-ATTR-01 proof
  not reached on GitHub, 18 / 18 locally). No integrity defect was demonstrated; none was excluded.
- **EX-5 obligations**, now owned in the backlog as `QAN-BL-CI-07`: before production release, prove authoritative
  database lease acquisition / release and knowledge integrity under concurrent load with a harness that measures
  actual ownership (not RPC-response arrival), keep detailed failure artifacts, re-prove the interrupted checks, and run
  CALL-ATTR-01 on a final-head CI. ITG-08 natural pauses and the voice obligations stay with VOICE-RECOVERY /
  `QANDEEL-REAL-EXPERIENCE-02`; `INTEL-SEMANTIC-REVIEW-01` and `QAN-BL-INTEL-05` / `-07` / `-08` stay open as assigned.

## 10. Results at hand-off

- **Local (§6):** every suite listed passes, the forward-safety mirror suite included (35 / 35).
- **Emulator (§7.1):** M1 and M4 PASS; Shared and Public PASS.
- **HONOR (§7.3):**
  - M1, M2, persistence, M4 naming and the Replay's historical development: PASS.
  - Video export on the phone: NOT VERIFIED.
  - Shared and Public: NOT TESTED.
- **Exported-video frames (§7.2):** they follow the history of topics, names and the return.
- **Not tested:** physical iPhone; real speech recognition and voice quality (VOICE is out of scope).
- **CI:** the iOS gates on the pull request are pending at hand-off.
- **Open for the Product Owner:**
  - `QAN-BL-VIS-03` (relations); the deferral is not approved.
  - The video export on the HONOR proof build.
- **Merge:** none without the Product Owner's explicit authorization. This is not a QRE-02 acceptance and not a claim of
  production readiness.
