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

**Added by the Final Correction round** (each declared at its line, with the previous value recorded). The scope of each
pin was read before it moved.
- `0211` joins the migration sequence:
  - `s8b-05-live-call-contract`: the last 23 migrations, `0211` after `0210`, with the order unchanged.
  - `canonical-home-placement-engine-contract` and `thread-establishment-evaluator-contract`: `0211` may name the Thread
    and Home tables exactly once each, in its one read JOIN. They newly assert that it writes or restructures no table,
    establishes no Thread, computes no placement and reads through `0210`'s own reader.
- `historical-projection-contract`:
  - The repository uses three owner-scoped RPCs (previously two). The third is `get_my_thread_relations_v1`.
  - New assertion: the server-only `0210` reader never reaches the API.
  - The WORLD rung's literal now includes `relations`.
- `s7-01-replay-secure-integration-contract`: the moment read is `read_my_replay_moment_analysis_v3` (v2 plus
  `thread_relations`); previously `…_v2`.
- `s7-03` / `s7-04` / `s7-05` Replay contracts: hash pins of the wire decoders, the runtime wire type, the Replay client and
  `LivingAnalysisMap.tsx` (FIX-2 and FIX-3). Previous pins `a007deae`, `9dc19efa`, `a7a83f41`, `a27c2f18`, `6972af89`.
- `thread-lifecycle-cross-session-continuity-contract` and `thread-runtime-integration-readiness-contract`:
  `index.d.ts` re-exports the additive `DisclosedThreadRelation` / `ThreadRelationKind`. Previous blob `0a703a95`; the
  lifecycle wire it re-exports is unchanged.
- `verify-migration-0210.mjs` (CI on `3654274e`): T6 now stamps the person's turn and then the reply, each in its own
  statement. One `UPDATE` over both rows had no guaranteed order. This is a fixture-order correction; no assertion changed.
- `3722fa42` (the long-Replay correction, §14) moves no pin. The contracts that read `ReplayCosmosWorld.tsx` and
  `history.ts` match on content that is unchanged.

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
| M2: during a call, C is established and the RELATED relation is written (position 69) while the whole world is open: 10 samples over about 2.5 min, all stable. The relation is not drawn (`QAN-BL-VIS-03`). **SUPERSEDED (§11):** drawn since FIX-2 | PASS |
| Persistence: after a server restart and an app relaunch, A «العمل والمدير» at THREADS | PASS |
| Persistence: after the call ends, a force-stop and a relaunch, the map draws all three topics. B shows the person's name «بيت أهلي» with «اسم من اختيارك». C «السفر 2026» and A «العمل والمدير» show «اسم اقترحه قنديل». «كل موضوعاتي الآن» shows the same | PASS |
| M4: QANDEEL's name is shown with «اسم اقترحه قنديل» | PASS |
| M4: B's rename was sent through the API's own route, `PATCH /conversation/threads/:id/alias`, the same request the app sends. After the call, the sheet's rename row sits in the guarded bottom band. The in-app rename passed on the emulator (§7.1). **SUPERSEDED (§13):** renamed in the app during a live call on the HONOR | INFO |
| M5: whole-conversation Replay (6:39) played. 0:00, an empty world. 0:45, A «العمل والمدير». From about 1:46 the camera stays on B «عائلتي»: the conversation there holds only filler lines, so no new topic appears and the camera holds by the plan. C arrives and the camera reframes to all three; 6:39, A, B and C, each named. **CORRECTED (§12):** the first hand-off said C arrived at 5:53; the exported video's own frames place it between 4:30 (B alone) and 4:50 (all three) | PASS |
| M5: B keeps QANDEEL's «عائلتي» in Replay. The person's «بيت أهلي» came after this conversation, so 0209 does not show it here; the current map does | PASS |
| M5: video export on the phone (6 attempts). Each time the API prepared the DOWNLOAD package and the pool served the export audio. Once, «جارٍ إنشاء الفيديو… 0%» showed. Each attempt then returned to «إنشاء فيديو» with no file, and logcat shows no video encoder starting. The cause is not isolated, and it is not established whether this predates the task. **SUPERSEDED (§12):** the cause was the proof harness (class A); video creation is verified on the phone | NOT VERIFIED |
| Shared and Public on the phone | NOT TESTED: the switcher sits in the guarded bottom band |

**Observations (INFO, outside this task, reported to the Product Owner).**
- During a call, the topic sheet's last row («تسمية الموضوع») sits half under the call box.
- A tap on that row's visible edge opened a numeric system keypad with no focused editor.
- **Both corrected (§13).**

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

**Superseded in part by §16.5** (the Final Correction round): the video export and `QAN-BL-VIS-03` are now resolved.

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

## 11. FIX-2 — established topic relations on the map and in Replay (the Product Owner's D1; `QAN-BL-VIS-03`)

**Path, end to end** (amendment R-5):
1. The canonical ledger (`0210`, unmodified).
2. `0211`'s owner-scoped reads: `get_my_thread_relations_v1` and `read_my_replay_moment_analysis_v3`.
3. The API mapper.
4. The WORLD rung's `relations: [{a, b, kind}]` on the wire.
5. Both mobile decoders, each refusing a malformed answer whole.
6. The existing COSMOS strand, on the current map and on every Replay moment.
7. The Replay player and the exported video, both drawn from the one plan.

**No new LLM call, no inferred relation, no new artwork.** `0210`'s server reader stays server-only.

| Acceptance (the Product Owner's 3.7) | Evidence | Result |
|---|---|---|
| 1. Two unrelated topics stay independent | `verify-migration-0211` ("independent until the conversation relates them"); HONOR: العمل and الرياضة carry no strand | PASS |
| 2. A relation discovered later becomes visible | `0211` verifier; the Replay fidelity test (moments before the relation draw none); HONOR: the strand between «بيت أهلي» / «Safar» and «السفر 2026» (`fix2-current-all-topics.png`) | PASS |
| 3. A corrected relation updates | `0211` (`RELATED` → `PART_OF` → `CONTAINS`: the latest per pair, at each position); Replay fidelity (the kind as known at each TC) | PASS (synthetic) |
| 4. A withdrawn relation disappears from the current map | `0211` (`NOT_RELATED` → `[]`); the current-world owner test | PASS (synthetic) |
| 5. Replay keeps its earlier valid existence | `0211` (a later `NOT_RELATED` never changes an old moment's `thread_relations`); Replay fidelity | PASS (synthetic) |
| 6. The exported video shows it at the correct position | Replay fidelity "before / after on the video frames" (player = export pixels); on the HONOR, the exported 25:03 video draws the strand at 7:07, 15:19 and 25:03, as the player did at those positions, and the earlier 6:39 video (before FIX-2) draws none (§12) | PASS |
| 7. Repeated judgements create no duplicate | the ledger keeps one row per pair; the wire refuses a second record for a pair; HONOR: one relation (id 18) after three calls | PASS |
| 8. Renaming either topic keeps the relation | HONOR: «Rihla» then «Safar» during a live call; the strand and relation id 18 unchanged (§13) | PASS |
| 9. A restart keeps the current relation | HONOR: after the call ends, a force-stop and a relaunch, the strand is drawn (`s7-ended.png`, `fix2-current-*.png`) | PASS |
| 10. Unauthorized or unavailable endpoints do not leak | `0211`: a topic with no Home is not in the world, nor its relation; an endpoint the projection does not disclose is never named; a stranger reads no relation; grants checked | PASS |
| 11. No additional provider call | the reads are SQL over the ledger; the HONOR runs used the FAKE provider only | PASS |
| 12. Map interaction and performance intact | the wide mobile regression (§16); the HONOR pinch, rename and PEEK checks during calls | PASS |

**Before / after.** Before: the HONOR run on `3654274e` (record §7.3) wrote the `RELATED` relation at position 69 and drew
nothing; the 6:39 Replay video exported then (`QANDEEL_67a4f99b.mp4`) has no strand. After: the same disposable database
on the `3722fa42` proof build draws the strand on the current map, in Replay and in the re-exported video (§12).

**Accessible words.** A focused or inspected topic states its relations with the approved S5-03C words («علاقة مع {0}» /
"Relation with {0}") as accessible names. They are invisible Views read by the screen reader (as S5-03C's), so on the
device they are verified by the owner tests, not by screenshots. Kind-specific words («جزء من» / "Part of", «يشمل» /
"Includes") are a **Copy Gate proposal only**, not implemented and not approved.

## 12. FIX-1 — video creation on the HONOR (the Product Owner's D2; `QAN-BL-REPLAY-EXPORT-01`)

**Where execution stopped.** The comparison ran against the REPLAY-RECOVERY-01 HONOR baseline (an 893.5 s export on the
same phone).
- The package was prepared (`ALREADY_PREPARED` after the first attempt).
- The pool's export audio requests were answered.
- Each export audio part then failed in the pool's media worker with `DECODE_FAILED`, so the app's export audio step
  answered failure (`FAILED AUDIO`). The existing encoder was never reached, so logcat showed no encoder start.
- The app showed its existing failure notice and returned to «إنشاء فيديو».

**Cause: class A, a defect of the proof harness, not of the product.**
- The harness's Replay pool (`replay-pool.mjs`) built `MediaWorkerService` without the `DistributionRepository` that
  production wires (`media-worker.module.ts`).
- An export part's fingerprint is recorded through that repository (CP2-B, `0207`). Without it, the worker fails every
  `REPLAY_EXPORT` part `DECODE_FAILED` (`media-worker.service.ts`).
- The production pool is wired with it, so this cannot happen there.
- `MAP-RECOVERY-01`'s own change on this path (the camera plan) was not involved. Classes B, C and D are excluded by the
  correction: with the repository wired and nothing else changed, the same Replay exports (below).
- **Correction in the harness:** the pool wires the repository exactly as production does.

**Correction in the product** (diagnostics only; no new encoder, engine, renderer, eligibility rule or copy):
- The export's failure keeps the audio step's own bounded word (`REPLAY_EXPORT_AUDIO_<failure>`).
- The video controller keeps the last attempt's bounded `cause` after the notice clears. It is never shown, never logged
  and has no content.
- The person still sees the existing failure notice, never a silent return.
- Tests: `export-engine.test.ts` ("the audio's own bounded word is kept beside AUDIO") and `replay-video.test.ts` ("a
  failed export says so and keeps its bounded cause after the notice clears").

**The workflow on the HONOR** (the production mobile path over the real API, the local Replay pool and the disposable
database; synthetic multi-topic data only):

| Step (the Product Owner's D2) | Short Replay: 6:39, 3 topics (harness corrected, before FIX-2) | Long Replay: 25:03, 295 moments, 5 calls (`3722fa42` proof build) |
|---|---|---|
| 1. Select the Replay | the whole conversation, from the conversation's «إعادة عرض المحادثة» | the same, after five calls |
| 2. Request the video | «إنشاء فيديو» | «إنشاء فيديو» |
| 3. Package | the DOWNLOAD package prepared by the API | the same |
| 4. Prepare the export audio | the pool's `REPLAY_EXPORT` parts answered, now with the repository wired | the same; no `DECODE_FAILED` |
| 5. Encoder | «جارٍ إنشاء الفيديو… N%» advanced to completion | advanced from 0 % to completion (the progress watcher read 26 % at 239 s and 98 % at 838 s; about 15 minutes on the phone) |
| 6. Complete | «الفيديو جاهز» | «الفيديو جاهز», a 25:06 video (`s10-v2.png`) |
| 7. Playable file | H.264 720 × 1280, 30 fps, 12 056 frames, 401.9 s; AAC mono 48 kHz, 399.9 s; 14 836 048 bytes | H.264 720 × 1280, 30 fps, 45 172 frames, 1 505.7 s; AAC mono 48 kHz, 1 503.7 s; 59 745 493 bytes, sha256 `7742c6da…` |
| 8. Save or share | «حفظ على الهاتف»: `Movies/QANDEEL/QANDEEL_67a4f99b.mp4` (18:48) | «حفظ على الهاتف»: `Movies/QANDEEL/QANDEEL_4c2c1b2b.mp4` (23:34). «مشاركة» opened the Android share sheet for `QANDEEL-02f16e39.mp4` and the app said «فُتحت قائمة المشاركة» (`s10-share-sheet.png`); it was dismissed with nothing sent. An earlier tap also saved `QANDEEL_a83ada4b.mp4` (23:31, the same size), so the phone holds two copies |
| 9. Visuals | 0:44 «العمل والمدير»; 5:00 and 6:40 the three topics «العمل والمدير», «عائلتي», «السفر 2026»; **no strand** (the "before" of FIX-2) | 0:44 «العمل والمدير»; 7:07 «بيت أهلي» with its strand; 15:19 «Rihla» with its strand; 25:03 the closing overview with «العمل والمدير», «الرياضة الصباحية», «Safar» and the strand (the "after" of FIX-2). The frames match the in-app player at the same positions (§14) |
| 9. Audio synchronization | both streams start at 0; the video runs 2.0 s past the audio (the closing overview's hold) | both streams start at 0; the same 2.0 s closing hold; speech present throughout (202 pauses of ≥ 0.6 s, mean −20.8 dB). The in-app player is clocked by this audio (RB-1), and the video shows the same topic as the player at each checked position (0:44, 7:07, 15:19, 25:03) |
| Result | PASS | PASS |

**Not measured.** The audio-to-frame offset was not measured below the one-second resolution of the player's position
readout. The voices are synthetic, with no lips to check. Publishing to the Public world stays unavailable («النشر في
العالم العام غير متاح حاليًا»), as before. The comparable REPLAY-RECOVERY-01 baseline was 893.5 s. The long Replay here
is 1 503.7 s.

`QAN-BL-REPLAY-EXPORT-01` is tombstoned on this evidence (§16.3).

## 13. FIX-3 — renaming a topic during a call (the Product Owner's D3)

**Causes, as demonstrated:**
- **The row under the call box.** The Personal PEEK's scroll window extended under the call box's inset, so its last row
  («تسمية الموضوع») sat half under it. This was overlapping layout regions, not touch interception.
- **The "numeric keypad".** A live turn re-rendered the sheet and closed an open editor. Android's keyboard (SwiftKey)
  stayed up in its numeric layout with no served view. This was keyboard-focus handling, not the harness's coordinates.

**Correction** (layout and focus only; the call UI, the sheet's design and the native voice engine are unchanged):
- Both Personal PEEKs (this conversation's and the current world's) scroll above a spacer the height of an active call's
  box.
- The editor survives a live turn: it holds its topic, and its draft is kept.
- Leaving the editor while it is open dismisses the keyboard.

Tests: `map-recovery-01-name-editor-live.test.tsx` and the extended `personal-current-world` /
`personal-detail-sheet` tests.

**HONOR** (Arabic RTL; 1200 px at 520 dpi, a 369 dp-wide screen; a live FAKE-provider call):

| Check | Result |
|---|---|
| This conversation's PEEK: «تسمية الموضوع» scrolls clear of the call box; the in-app editor opens with the text keyboard; «Rihla» is saved during the call (`PATCH …/alias` 200, alias row 7) | PASS |
| The current world's PEEK: the editor survives three live turns with its draft «RihlaGo» | PASS |
| «إلغاء» sends nothing | PASS |
| «Safar» is saved during the active call (alias row 8, 20:19:54Z); the map shows «Safar» with «اسم من اختيارك»; the strand to the family topic is kept | PASS |
| No duplicate topic (four topics); relation id 18 unchanged | PASS |
| After the call ends: «Safar», «اسم من اختيارك», the strand (`s7-ended.png`) | PASS |
| The numeric keypad: not seen again after the correction; its cause was the editor closing under a live turn (above) | RESOLVED BY THE CORRECTION |
| **Residue (INFO):** in the current world's PEEK, each live turn scrolls the sheet back to the top. The editor and its draft survive, but its buttons slide back under the call box until the person scrolls again. The cause is not isolated | OPEN: `QAN-BL-VIS-04` (§16) |

## 14. FIX-4 — the knowledge-driven Replay camera (the Product Owner's D4; amendment R-6)

The camera stays still while no knowledge changes. The Product Owner accepts that the earlier synthetic hold on «عائلتي»
is not a defect.

`camera-plan/v1.2` adds one rule inside the existing vocabulary: a step at which a relation between two drawn topics is
understood, corrected or withdrawn is a `REVEAL_CONNECTION` framing those topics. It comes after that step's own topic or
rename shot. Segments are sequential, so events close together are delayed, never dropped. There is no timer and no live
focus.

| Event | Shot | Evidence |
|---|---|---|
| A new topic | `APPROACH_TOPIC` (v1.0) | `replay-cosmos.test.ts`, fidelity |
| A return to an earlier topic | `APPROACH_TOPIC` (v1.1, R-4) | fidelity, §7.2 |
| New analytical knowledge within a topic (a Reading bound) | `REVEAL_CONNECTION` / `FOLLOW_CONNECTION` (v1.0) | `replay-cosmos.test.ts` |
| A relation understood | `REVEAL_CONNECTION` (v1.2) | fidelity "the camera frames each relation change at its own position" |
| A relation corrected or withdrawn | `REVEAL_CONNECTION` (v1.2) | the same test |
| A historical rename | `APPROACH_TOPIC` (v1.1) | fidelity, §7.2 |
| The closing overview | `CLOSING_OVERVIEW` (v1.0) | `replay-cosmos.test.ts` |
| Close-together events | each shot starts at `max(its disclosure, the previous end)`; none dropped | the same test |
| Missing analysis | source first: the message plays and the stage is empty or held; nothing invented | REPLAY-RECOVERY-01's tests, fidelity (long stalled) |

**On the HONOR** (`3722fa42` proof build; the whole conversation's Replay, 25:03, 295 moments, five calls):

| Position | Frame |
|---|---|
| 0:44 | «العمل والمدير» alone |
| 7:07 | «بيت أهلي» (the person's name, given before this call), its strand toward the travel topic |
| 15:19 | «Rihla», the strand to the family topic. This is the name as it stood then; «Safar» came later |
| 25:03 | the closing overview: «العمل والمدير», «الرياضة الصباحية», «Safar», the family topic and the strand |

The camera holds while filler lines change nothing, as accepted.

**Defect found and corrected on this Replay** (`3722fa42`): the first long, multi-topic Replay on the phone stayed black
on «يُجهَّز الصوت…», with the app's JS thread busy for over nine minutes.
- **Cause.** The world rebuilt every answered moment's stage on each of the 1 475 analysis answers while they arrived:
  quadratic work. Timed off the phone over the captured wire, one full build of all 295 moments takes 1.5 s.
- **Correction.** `replayWorldStages` builds nothing while any read is pending, then builds each moment once, with the
  same stages and the same refusals.
- **Test.** `map-recovery-01-world-stages.test.ts`. Negative control: with the pre-check reverted in place, 60 moments
  cost 1 465 disclosures instead of 295, and the test fails.
- **After the correction.** The same Replay plays at once, and the JS thread is not among the busy threads.
- **Scope.** The per-moment builder, the timeline, the camera plan and the video's own builder are unchanged.

## 15. FIX-5 — analytical detail that persists (the Product Owner's D5; M3 completed)

**The synthetic conversation.** One conversation of five FAKE-provider calls (334 turns) on the disposable database.
Scripted lines establish four topics: العمل, العائلة / «بيت أهلي», السفر / «Rihla» / «Safar», الرياضة. They also
establish durable objects:
- an occupation fact («أعمل مهندس برمجيات منذ خمس سنوات»);
- a decision corrected by the person: July, `SUPERSEDED`, replaced by August («سأسافر إلى تركيا في شهر أغسطس»);
- a preference («أفضل الجري في الصباح الباكر»);
- Readings, each with its evidence;
- one `RELATED` relation (id 18, position 69).

The post-response intelligence ran over SQL, with no paid provider. No private conversation was used.

**Trace** (one object of each family):
1. the source turn;
2. its semantic establishment (`memories`; the Reading's events);
3. its durable record;
4. the owner-scoped projection (`get_session_historical_projection_v2` at `ANALYTICAL_OBJECT`, TC 312: six Readings
   with lineage, the materials and confidences);
5. its topic (`thread_reading_bindings`: the morning-run Reading on الرياضة; the Turkey trip Reading on «Safar» and
   العائلة);
6. its depth (the rung «القراءات والنتائج»);
7. its inspection surface (the PEEK; «فهم قنديل»);
8. its history (Replay at each moment's TC).

**A fixture limit, not a map failure.** The العمل Reading is grounded on a focus that no topic took (the generator then
picked the latest focus), so it has no topic binding and is not placed under العمل. It is listed in «فهم قنديل».

| Acceptance (the Product Owner's 6) | Evidence | Result |
|---|---|---|
| 1. Detailed knowledge after the conversation | «فهم قنديل»: two Readings with their text, confidence («يتشكّل») and evidence (`fix5-understanding-*.png`) | PASS |
| 2. After an app restart | a force-stop and a relaunch: the same Readings and topics (`fix5-restart-map-session.png`) | PASS |
| 3. After a server restart | knowledge written in call 3 (19:17 – 19:31Z) read after three server restarts (19:43, 19:55, 20:08Z) | PASS |
| 4. In a subsequent session | reachable in the later calls (4 and 5) and in «كل موضوعاتي الآن» (the cross-conversation current world). **A second conversation was not created**, so a different conversation reading it is NOT TESTED | PARTIAL |
| 5. Zoom and inspection reach the detail | session mode, the rung «القراءات والنتائج» near الرياضة: tapping the Reading's mark opens the PEEK «قراءة» with «الجري في الصباح…» and its lineage «داخل خيط، ثم سياق.» (`s8-13.png`) | PASS |
| 6. Corrections reflected | the evidence shows August, not July (the July decision `SUPERSEDED`); «Safar» replaces «Rihla» | PASS |
| 7. Replay keeps only the knowledge of its position | §14 (HONOR: «Rihla» before «Safar»; topics in order); the `0211` verifier and the fidelity tests (no hindsight) | PASS |
| 8. No LLM call to rebuild the map | the map's reads are SQL. The spend line of «فهم قنديل» counts `ai_provider_calls` rows written by the harness's synthetic DeepSeek double (key `synthetic-proof-not-a-key`, `HONOR_PROVIDERS=FAKE`): no real or paid call | PASS |

Memories, claims and the other families stay on the existing inspection surfaces (PERSONAL-DETAIL-01, NAV-04). No new
map body was invented.

**Residue (INFO).** The COSMOS register of unplaced `EMERGING_FOCUS` marks (150 focuses after five calls) covers the
left of the screen and takes taps aimed at «اذهب إلى الأقرب». Added as evidence to `QAN-BL-VIS-01` (heavy-history density;
owner `LA-SCALE-01`), not a new item (§16).

## 16. CI, governance and results of the Final Correction round

### 16.1 CI on `3654274e` (read before this round; nothing re-run)

| Workflow | Result | Disposition |
|---|---|---|
| Mobile CI | SUCCESS | — |
| API CI | FAILURE: `verify-migration-0210.mjs` (T6) | A fixture-order defect: one `UPDATE` stamped two turns in no guaranteed order. Corrected in `f126f3a5` (§5). Not a product defect; EX-5 / `QAN-BL-CI-07` untouched |
| iOS World gate | FAILURE: iPhone 17 ar, SE-FU-2 (the card step tapped one fixed point that a mark could cover) | Corrected in `f126f3a5`: the step tries candidate empty points. No assertion weakened |
| iOS Replay gate | FAILURE as a run: iPhone 17 en and ar SUCCESS; the SE / 16e job CANCELLED ("not acquired by Runner … after multiple attempts") | Infrastructure (macOS runner capacity). Nothing ran, so nothing failed. Not retried, to keep the one-push rule |

### 16.2 Local verification of the Final Correction round (final state)

The worktree's `node_modules` are junctions to an older worktree, so `@qandeel/runtime` resolves to a stale build. The
typecheck and the API tests ran with a temporary `paths` mapping to this worktree's `packages/runtime/src`, deleted
afterwards; nothing was installed.

| Check | Result |
|---|---|
| Root contracts (`tests/*.test.mjs` except forward-safety) | 1 898 / 1 898 pass |
| Forward-safety mirror suite, run alone | 35 / 35 pass |
| Task-closure governance contract | 25 / 25 pass |
| `verify-migration-0210` on a fresh disposable database (every migration through `0211` applied) | 19 / 19 scenarios, verified |
| `verify-migration-0211` on the same fresh database | 5 / 5 scenarios, verified |
| API jest (temporary runtime mapping) | 54 suites, 1 362 tests pass |
| Mobile jest, wide regression | 156 suites. 1 659 pass, 3 skipped and 1 timeout under load (`cosmos-personal-centring`, 20 / 20 when run alone) |
| Mobile jest, the FIX-2 / FIX-3 / FIX-4 / long-Replay suites on the final state | 11 suites, 105 pass, 3 skipped |
| Replay suites | 21 / 21 suites, 299 tests |
| `s7-03` / `s7-04` contracts after the `LivingAnalysisMap.tsx` re-anchor | 129 / 129 |
| Mobile typecheck | 0 errors |
| ESLint on the changed mobile files | 0 errors (the 3 `array-type` warnings in `adapters.ts` are on `main` already) |

**What failed along the way, and why.**
- Three root contracts failed while the HONOR harness's copy of its API entry sat in `apps/api/scripts/`. Their substrate
  reach checks forbid it. The copy is the harness's, never committed, and was removed. The three files then pass.
- The forward-safety suite failed 10 / 35 when run beside the wide mobile run while files changed: the mirror's
  `expo install --check` / `expo-doctor` contract did not reproduce. It passes run alone on the final state (above).
- `verify-migration-0210` failed one scenario on a reused database ("every scope DISABLED / UNSATISFIED again": two found,
  left from an earlier run). A fresh database passes.
  The cluster's Replay pool role had to be returned to `NOLOGIN` first, because `0196` refuses a login role.
- The code of `aa9ba97f` failed ESLint's `react-hooks/refs` rule (a ref read during render). The held topic is now React
  state, compared by `sameServedThread`, and the keyboard close reads a ref synced in an effect. The behaviour is
  unchanged, and the FIX-3 tests pass. The `LivingAnalysisMap.tsx` pin is re-anchored on the same declared FIX-3 line
  (`s7-03`, `s7-04`).

### 16.3 Backlog (BG-05 / BG-08 / BG-06)

- **Tombstoned on evidence (BG-08):**
  - `QAN-BL-VIS-03`, by FIX-2 (§11, and the exported video in §12);
  - `QAN-BL-REPLAY-EXPORT-01`, by FIX-1 (§12; the second exit route: the proof harness, with a production-path export
    of a longer Replay on the same phone).
- **Admitted (BG-06):**
  - `QAN-BL-VIS-04` (`MEDIUM`, `OPEN — UNASSIGNED`; FIX-3's residue, §13);
  - `QAN-BL-MOT-05` (`HIGH`, `DEFERRED — OWNED` by `LIVE-KNOWLEDGE-MOTION-01`; §16.4).
- **Evidence added, no field changed:** `QAN-BL-VIS-01` (FIX-5's residue, §15).
- **Unchanged:** `QAN-BL-CI-07` (EX-5), `QAN-BL-VIS-02`, `QAN-BL-NAV-04`, `QAN-BL-INTEL-05` / `-07` / `-08`,
  `QAN-BL-MOT-01` and every other release blocker.
- **FIX-5 (4)** is PARTIAL (a second conversation was not created). It is an acceptance gap of this round, reported to the
  Product Owner here and in the final report. It is not a product defect, so no backlog item is admitted for it.
- **Index after this change:** 129 items; 63 / 7 / 19 / 40 by status, 72 / 52 / 5 by severity (counted mechanically).

### 16.4 The Product Owner's Live Knowledge Motion decision (2026-12-02), recorded

- **Diagnosis** (delivered to the Product Owner; read-only).
  - No knowledge motion plays live. T-10's semantic motion (M3) was replaced by the COSMOS stage (COSMOS D-5 / P9).
  - Meaning Ignition never shipped (`QAN-BL-MOT-01`: T-12 found no truthful trigger).
  - P9 promised to reveal what is newly disclosed, but the `newlyDisclosed` record is not computed on the COSMOS path,
    and no task owned it.
  - **Correction of an earlier statement:** the nebula's ambient drift does not run during calls. The accepted B-11
    decision pauses it for the whole call (`drift={!driftPaused}`, `LivingAnalysisMap.tsx`).
- **Decision.** The decision is recorded as backlog `QAN-BL-MOT-05`, not `QAN-BL-MOT-02` as proposed: that identifier,
  and `-01` – `-04`, are T-12 tombstones. The item is `HIGH`, `DEFERRED — OWNED` by `LIVE-KNOWLEDGE-MOTION-01`, a
  production-release blocker, with final acceptance in `QANDEEL-REAL-EXPERIENCE-02`. The task:
  - is approved as the next task after `MAP-RECOVERY-01`, before `VOICE-RECOVERY`;
  - is not started, and nothing of it is implemented here;
  - has its scope, preserved behaviours, semantic-truth rules and prohibitions in the backlog item.
- **History preserved.** The T-10, T-12 and COSMOS D-5 / P8 / P9 records stay as written; the new item says why the task
  exists.
- **Revised sequence:**
  1. `REPLAY-RECOVERY-01` (merged, #422);
  2. `INTEL-RECOVERY-01` (merged, #423);
  3. `MAP-RECOVERY-01` (this pull request, #424);
  4. `LIVE-KNOWLEDGE-MOTION-01` (approved, next);
  5. `VOICE-RECOVERY`;
  6. IDENTITY & PREFERENCES;
  7. `QANDEEL-REAL-EXPERIENCE-02`.

### 16.5 Results at hand-off of the Final Correction round

- **FIX-2 (D1):** PASS on the 12 acceptance items. Relations are drawn on the current map, in Replay and in the exported
  video. `QAN-BL-VIS-03` is tombstoned.
- **FIX-1 (D2):** PASS. The cause is the proof harness (class A). On the HONOR, a short (6:39) and a long (25:03) Replay
  video were made, both saved, and the long one shared, and both were inspected. `QAN-BL-REPLAY-EXPORT-01` is
  tombstoned.
- **FIX-3 (D3):** PASS. Renaming works in the app during a live call (Arabic RTL, a 369 dp screen). Residue:
  `QAN-BL-VIS-04`.
- **FIX-4 (D4):** PASS (`camera-plan/v1.2`; on the HONOR, 25:03).
- **FIX-5 (D5):** PASS on (1) – (3) and (5) – (8). (4) is PARTIAL: a different conversation was not tested.
- **The long Replay:** a 295-moment Replay no longer stalls the phone (`3722fa42`).
- **CI:** see §16.1. Nothing was re-run. The consolidated push of this round is the only push.
- **Not tested:** the physical iPhone; real speech recognition and voice quality (VOICE is out of scope); Shared and
  Public on the HONOR.
- **Merge:** none without the Product Owner's explicit authorization. This is not a `QANDEEL-REAL-EXPERIENCE-02`
  acceptance and not a claim of production readiness.

### 16.6 Final CI remediation (the Product Owner's authorization of 2026-12-03, after the review of `f86e6324`)

CI on `f86e6324`, read once, nothing re-run or cancelled:

| Workflow / job | Result | Root cause | Class |
|---|---|---|---|
| API CI, `verify-api` | FAILURE: 2 of 1 358 in `npm run test:database` (`3 !== 2`) | Two contracts still counted two RPCs in `historical-projection.repository.ts`. `0211`'s owner-scoped `get_my_thread_relations_v1` (FIX-2) is the authorized third. They live in `database/tests/`, outside the local root run, so §16.2 missed them | CONTRACT |
| API CI, Validation evidence | FAILURE | Records `verify-api`'s failure (`NOT GREEN`); nothing of its own | downstream |
| Mobile CI; iOS Targeted Gate | SUCCESS | — | — |
| iOS Replay gate, iPhone 17 en / ar | SUCCESS | — | — |
| iOS Replay gate, iPhone SE / 16e | CANCELLED | No runner was assigned and no step ran. GitHub's annotations: "The job was not acquired by Runner of type hosted even after multiple attempts" and "Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times" | INFRASTRUCTURE |
| iOS World gate, iPhone 17 en / ar | CANCELLED | The same annotations; no runner, no step | INFRASTRUCTURE |
| iOS World gate, iPhone SE / 16e, X-PAN-ZOOMED | FAIL: 0, −35 for 0, −60 (tolerance 20 pt) | Below | UNRESOLVED at event level; evidence: pre-existing and intermittent, not a product regression |
| iOS World gate, iPhone SE / 16e, `p-door` | 5 cases NOT TESTED | Below | HARNESS / known cold-launch first-tap class (SE-FU-1) |

**FIX-CI-1 (CONTRACT).**
- `database/tests/cosmos-e2-current-personal-world-v1.test.mjs` (E) and `cosmos-e2-thread-names-v1.test.mjs` are
  re-anchored on the authorized set, not on a count. The repository's reads must be exactly
  `get_session_historical_projection_v2`, `get_user_current_personal_world_v1` and `get_my_thread_relations_v1`.
- E also pins the relations read as the caller's own: their token, `p_session_id` / `p_tc` only, and no `p_user_id` or
  privileged role. It also pins that the current world asks only for relations among the topics it disclosed.
- **Negative controls**: the repository is mutated in place, both contracts are run, and the exact bytes are restored and
  checked. Each mutation fails:
  - a fourth RPC: both fail;
  - the relations RPC replaced by the server-only reader: both fail;
  - the relations RPC removed: both fail;
  - the current-world RPC replaced: both fail;
  - a `p_user_id` added: E fails;
  - the current world not scoped to its own topics: E fails.
- **Local results:**
  - `npm run test:database`: 1 358 / 1 358;
  - the HIM preflight test: 6 / 6;
  - the API's two `tsc` projects: 0 errors (temporary runtime mapping, deleted);
  - root contracts: 1 898 / 1 898;
  - task-closure governance: 25 / 25;
  - forward-safety: 35 / 35.
  - `build:api` was not run locally: the junction worktree's stale runtime. Its `tsc` project is the same.

**FIX-CI-2, X-PAN-ZOOMED.**
- **Same input.** The test, the drag and the path are identical on `3654274e` (0, −44, PASS), on `main` `82344540`
  (0, −44, PASS) and on `f86e6324` (0, −35):
  - the drag is (244, 454) → (244, 394) at 500 pt/s with no hold;
  - the path is "Go to the nearest" at `threads`;
  - the overlay frames are the same.
- **Same state before the drag.** Its frame matches `main`'s (PSNR 54 dB, status bar excluded). Neither M1 nor any later
  change alters the zoomed state.
- **Same pan code.** Between `3654274e` and `f86e6324`, no file of the pan path changed (`cosmos/skia`, `map/camera`, the
  owners' pan). The fixture serves no relations, so FIX-2 draws nothing in this scene.
- **The runner image does not explain it.** `main` measured 0, −44 on the same image (20261130.0538.1).
- **The history is bimodal.** Every SE run since 2026-11-27 measured 0, −44. The value 0, −34 / −35 appeared on
  `385c1b36` (2026-11-28) and on `8b2e171d`, `ecf5ea08` and `78be6ebe`, none of which changed COSMOS.
- **Likely mechanism (not proven at event level).** The pan activates after 8 pt (`minDistance(8)`). At 500 pt/s a 60 Hz
  sample is about 8.3 pt, so activation on the first or the second sample moves the result by about one sample, ~9 pt.
- **Disposition.**
  - Classification C: pre-existing, unrelated to this task. Mechanism A is the most likely one.
  - No tolerance, drag, matching rule, harness or product code is changed.
  - Recorded as `QAN-BL-CI-04`'s residue.

**FIX-CI-3, `p-door`.**
- **What happened.** In the first Personal entry after the cold launch, Maestro tapped the door at 309,44. The driver
  reports the tap took 0.9 s. The hierarchy changed, and the rail did not appear within 60 s; the screenshot shows the
  Conversation.
- **The door works in the same job.**
  - The same flow on the same door passed later (`pl-door`, 23:09:46).
  - The native layout test opened the Analysis through the door in 3 181 ms. The usual range is 2.7 – 5.5 s.
- **Unchanged code.** No file of the door changed in this task (`ConversationSurface.tsx`).
- **Disposition.**
  - This is the recorded class of the SE first-tap failure (SE-FU-1, Future Improvements 022; `QAN-BL-CI-04`).
  - The harness never retries the door by the Product Owner's design. Nothing is changed.
  - The five cases (P-TAP-RAIL, P-TAP, F1-RESOLVED, P-PAN, P-PAN-RAIL) are **NOT TESTED** on `f86e6324`.
  - They passed on the SE cell of `3654274e` and of `main` `82344540`. Their evidence on the final head comes from that
    head's own gate run.

**Pushed head.** The contract change was pushed once, as `69c9ece0`. Its CI is read in §16.7.

### 16.7 CI on `69c9ece0`: what the first failure had hidden

`verify-api` stops at its first failing step. On `f86e6324` that step was `npm run test:database`, so no PostgreSQL
verifier after it ran. On `69c9ece0`, `test:database` passed and the job reached S7-01's verifier (0169), which failed
with 33 of 35 (A02, A03).

**Local reproduction.** On a disposable PostgreSQL 17.10 cluster (`:55521`, never `:55492`):
- A fresh database was built the way CI builds it: the bootstrap, then every migration up to 0211.
- The workflow's 47 PostgreSQL steps were run in its own order, from S7-01 to 0211's verifier, and each was run to the
  end so that no failure could hide another.
- 0169 failed exactly as on CI (33 / 35, A02 and A03). Four more failures were hidden behind it.

| Verifier (CI step) | Failure | Root cause | Class |
|---|---|---|---|
| 0169, S7-01 | A02: the `replay_private` census; A03: `authenticated` executes `public.read_my_replay_moment_analysis_v3` | 0211 adds, in the S7-01 pattern, the moment read v3 (a public INVOKER wrapper and a `replay_private` definer). 0169 names 0207's, 0208's and 0209's additions exactly, and not 0211's | CONTRACT |
| 0175, S8A-04 Shared Social Memory | condition 9: an unclassified client function can reach a Shared body | The v3 read reaches one only through its v2, which is classified. v3 itself was not | CONTRACT |
| 0194, 0195, 0196 | "after 0196 exactly …, then 0210" | The exact list of later migrations ends at 0210 | CONTRACT |
| 0207 (same pin as above) | `files.slice(-5)` ends at 0210 | The same list | CONTRACT |

**Fix.** Each is a declared re-anchor on the terms 0208 / 0209 / 0210 used, naming 0211's one addition exactly:
- 0169: `MR01_DEFINERS` is exactly `replay_private.read_my_replay_moment_analysis_v3(uuid,uuid,integer)`. It joins A02's
  exact census, and its wrapper is excluded in A03 as its predecessors' are. Every A02 rule holds for it: pinned, built
  on `auth.uid()`, no dynamic SQL, and no `public`, `anon` or `service_role` grant.
- 0175: the v3 read is classified `EXCLUDES` ("only through its v2"), and is expected only where 0211 is applied.
- 0194, 0195, 0196: "… then 0210, then 0211". 0207: `files.slice(-6)` ending in 0211.

No migration, product code, API, mobile code, workflow or tolerance changed.

**Negative controls** (on disposable databases; each plant is removed and the verifier then passes again):
- A second, unadmitted `replay_private` definer: 0169 A02 fails.
- An unclassified client read that reaches a body through v3: 0175 condition 9 fails.
- `anon` granted on the v3 wrapper: 0169 does not see it, and never did for 0207 / 0208 / 0209's wrappers either. 0211's
  own R0a fails (1 of 5), as designed.
- A temporary `0212_negative_control_only.sql` in `database/migrations`: 0194, 0195 (15 / 16), 0196 (32 / 33) and
  0207 (12 / 13) each fail. The file was then deleted.

**Local results on the final tree:**
- All 47 PostgreSQL steps on a fresh database: 47 / 47 PASS. They run from S7-01 to 0211, and include 0169 35 / 35,
  0175, 0194, 0195 16 / 16, 0196 33 / 33, 0207 13 / 13, 0209 19 / 19, 0210 19 / 19 and 0211 5 / 5.
- The INTEL-04 synthetic proof on a disposable copy: 22 / 22. It ran transpile-only, because the junction worktree's
  runtime is stale. CI builds its runtime.
- The root contracts that read these verifiers: 100 / 100.
- Not run locally:
  - the Replay media proofs (ffmpeg, rclone);
  - the Redis smokes;
  - the live-PostgREST proofs.
  None enumerates the function catalogue or the migration list.

**The rest of CI on `69c9ece0`** (nothing re-run or cancelled):

| Workflow / job | Result | Root cause | Class |
|---|---|---|---|
| Mobile CI | SUCCESS | — | — |
| iOS Replay gate, iPhone 17 en; iPhone SE / 16e | SUCCESS (the SE cell, cancelled on `f86e6324`, ran: every case PASS) | — | — |
| iOS Replay gate, iPhone 17 ar | C-SEEK-PLAYING NOT TESTED; every other case PASS | Precondition: Maestro delivered the touches too late for a step back and forward while playing. No product assertion failed | HARNESS; the recorded class of `QAN-BL-CI-04` / `QAN-BL-CI-06` |
| iOS Targeted Gate, ITG-02 | FAIL; ITG-03 … ITG-09 NOT TESTED | The start command was executed (`STARTED`, `PREPARING`), but the call's socket was closed by the server with 4008 `SILENCE` in `AWAIT_HELLO`: the app sent no hello in time. The runner's load average was 132 (60 % sys). The same signature, at a load of 133, failed ITG-02 on `a9b3a6a9`. The same code passed on `f86e6324` | INFRASTRUCTURE (runner overload); the class of INTEL-RECOVERY-01's EX-1 |
| iOS World gate, iPhone SE / 16e | SUCCESS, 31 / 31 PASS | X-PAN-ZOOMED 0, −44 (worst pair 16 pt, five pairs). The five P cases that were NOT TESTED on `f86e6324` pass, so both SE observations of §16.6 are intermittent on unchanged code | — |
| iOS World gate, iPhone 17 en | S-EXPANDED FAIL, S-CONV-ENTRY FAIL, S-LAND NOT TESTED; every other case PASS (Personal, Public, native gestures) | The harness annotated each one "INFRASTRUCTURE: … exceeded its 150 s bound and was terminated; no result from it is evidence": `sx-expand`, `sx-conv` and `sl-1` were killed (exit 124) | INFRASTRUCTURE (simulator / driver slowness) |
| iOS World gate, iPhone 17 ar | S-LAND NOT TESTED ("the simulator could not be turned", Maestro `setOrientation`); 30 PASS, including S-EXPANDED and S-CONV-ENTRY | `sl-2` and `sl-l` were killed at the 150 s bound | INFRASTRUCTURE |

**Maestro flow durations** (from each job's `gate.log`; scratchpad `flow-durations.cjs`):

| Job | Median | p90 | Max | Flows over 100 s | Killed at 150 s |
|---|---|---|---|---|---|
| iPhone 17 en, `69c9ece0` | 39 s | 122 s | 173 s | 7 | 3 |
| iPhone 17 ar, `69c9ece0` | 50 s | 113 s | 173 s | 6 | 2 |
| iPhone SE, `69c9ece0` | 22 s | 42 s | 90 s | 0 | 0 |
| iPhone 17 en, `main` `82344540` (SUCCESS) | 32 s | 50 s | 110 s | 1 | 0 |

**The Shared path is the same code as `main`'s:**
- `owners/shared.ts`, `sheet/CosmosDetailSheet.tsx` and `shared-world/` are unchanged by this task.
- The Shared owner passes no `centring`, so its `step` is the previous one.
- The new strands in `stage.ts` are drawn only when `world === 'PERSONAL'`.
- The pinch's `named` is non-null only in the Personal world.
- On this head, the same three cases pass on the iPhone SE (same workflow, same build). S-EXPANDED and S-CONV-ENTRY also
  pass on iPhone 17 ar. All three passed on `main`'s iPhone 17 en.

**Replay, iPhone 17 ar, C-SEEK-PLAYING.**
- On `69c9ece0` both steps landed where they were touched: 5.6 s and 20.6 s (on `f86e6324`: 5.8 s and 20.6 s).
- Playback went on unbroken to the end (`cont=OK`, `end=1`).
- Only the first touch arrived later, at 14.1 s of playing against `f86e6324`'s 11.9 s. That is after the long turn, so
  the case's own precondition was not met and the harness recorded NOT TESTED. It did not record a FAIL.
- The same case passes on this head's iPhone 17 en and iPhone SE, and on `f86e6324`'s iPhone 17 ar. The Replay engine
  is unchanged since `f86e6324`.
- IOS-NATIVE-AUDIO stays NOT TESTED by construction; it belongs to the device pass.

**Approved scoped exceptions (the Product Owner's "Exception Approval & Final Closure Authorization", 2026-12-03, for
the reviewed head `69c9ece0`).**

Each exception is limited to the failure signature and the equivalent evidence above, and is not a waiver for any future
failure. The results stay what they were: FAIL stays FAIL and NOT TESTED stays NOT TESTED. Nothing is relabelled PASS,
and no backlog item is created.

| ID | Gate | Case | Result on `69c9ece0` | Approved disposition | Equivalent evidence |
|---|---|---|---|---|---|
| EX-MAP-01 | Replay, iPhone 17 ar (run 47046339000) | C-SEEK-PLAYING | NOT TESTED | Maestro timing | Both steps landed (5.6 s, 20.6 s) and playback was unbroken. The case passes on this head's iPhone 17 en and SE and on `f86e6324`'s ar |
| EX-MAP-02 | World, iPhone 17 en (run 47046339101) | S-EXPANDED | FAIL | Harness timeout (`sx-expand` killed at 150 s) | Passes on this head's SE and ar and on `main`'s iPhone 17 en; the Shared path is unchanged |
| EX-MAP-03 | World, iPhone 17 en | S-CONV-ENTRY | FAIL | Harness timeout (`sx-conv` killed at 150 s) | The same |
| EX-MAP-04 | World, iPhone 17 en | S-LAND | NOT TESTED | Entry precondition not completed (`sl-1` killed at 150 s) | Passes on this head's SE and on `main`'s iPhone 17 en |
| EX-MAP-05 | World, iPhone 17 ar | S-LAND | NOT TESTED | Simulator orientation failure (Maestro `setOrientation`; `sl-2` / `sl-l` killed at 150 s) | The same |
| EX-MAP-06 | Targeted Gate, iPhone 17 (run 47046339097) | ITG-02 | FAIL; ITG-03, -04, -05, -06, -07, -08, -09 NOT TESTED | The EX-1 runner-overload pattern (4008 `SILENCE` / `AWAIT_HELLO`, load 132) | Passes on `f86e6324`. The same signature occurred on `a9b3a6a9` and `4cb7c7ea`. No call, handshake or audio change. VOICE-RECOVERY stays separate |

World gate on `69c9ece0`: 89 of 93 PASS.
- iPhone 17 en: 28 PASS, 2 FAIL, 1 NOT TESTED.
- iPhone 17 ar: 30 PASS, 1 NOT TESTED.
- iPhone SE: 31 / 31.

X-ANCHOR, X-PAN-AFTER-PINCH, X-PAN-ZOOMED and the native double-tap and pinch tests pass on all three. The zoom engine,
gesture architecture, Replay player, Shared World and Public World are not reopened.

The D1, D2 and D3 dispositions are not authorized by this approval and stay pending. Every production release blocker and
deferred obligation stays open, among them QRE-02's natural acceptance and the real-iPhone acceptance.

**Fresh runtime, type and build.** `@qandeel/runtime` is type-only (`src/index.d.ts`, no JavaScript). The junction
worktree resolves it to another worktree's stale copy, so the checks ran with temporary tsconfigs mapping it to this
branch's own `packages/runtime/src`; the tsconfigs were deleted afterwards:
- `tsc -p apps/api` (`--noEmit`): 0 errors.
- `tsc -p apps/api/tsconfig.scripts.json` (`--noEmit`): 0 errors.
- `nest build`: exit 0, into a scratch `outDir`.
- The same `tsc` against the stale copy reports 8 errors. This is a control: it shows the mapping took effect.
- The INTEL-04 synthetic proof, type-checked by ts-node with no transpile-only: 22 / 22, on a disposable copy of the
  fresh database, then dropped.

**Final head.** The six verifier re-anchors and these records are pushed once. Then:
- The API validation of the new head is required.
- The iOS evidence of `69c9ece0` (with EX-MAP-01 … 06) stands for it, because nothing the iOS gates build or run changes between the two heads.
- Workflows that the push triggers by itself are read, not restarted.
