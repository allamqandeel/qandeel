# QANDEEL LIVE-KNOWLEDGE-MOTION-01 — Living Knowledge Formation & Truthful Visual Motion: Implementation Record v1

**Task (2026-12-03):** `LIVE-KNOWLEDGE-MOTION-01` — **FINAL COMPLETION — INTEGRATED ON `main` `62cd3c7a` (MAP-RECOVERY-01,
PR #424, MERGED) — ONE PULL REQUEST FOR REVIEW — NOT MERGED.** §11 is the current account: the Product Owner's Final
Correction & Completion round and the Bounded Final Completion Directive, the integration, and the evidence. §1 – §10 are
kept as written for `eb9180bc`; where §11 changes a status or a finding, §11 binds.

- **Backlog:** `QAN-BL-MOT-05` (`HIGH`, production-release blocker, **still open**); `RECOVERY-01` Task 4.
- **Mode:** isolated local development under the Product Owner's Execution Contract v1.0 and its Focused Completion &
  HONOR Physical Proof instruction.
- **State:** nothing is pushed, no pull request is open and nothing is merged.
- **Dependency:** the task depends on `MAP-RECOVERY-01` (PR #424), which is not merged.
- **Not declared:** neither `QANDEEL-REAL-EXPERIENCE-02` acceptance nor production readiness.
- **Evidence:** every proof below is synthetic; the device proof runs over a synthetic proof world.

**Its controlled amendment:**
[`QANDEEL_LIVE_KNOWLEDGE_MOTION_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_LIVE_KNOWLEDGE_MOTION_01_CONTROLLED_AMENDMENT_v1.0.md)
(CANDIDATE; binds only on merge). The amendment states the rules (K-1 – K-3, M-1 – M-5). This record gives the
implementation and the evidence.

---

## 1. Position and authority

- **Authority:**
  - The Product Owner's "LIVE-KNOWLEDGE-MOTION-01 — Living Knowledge Formation & Truthful Visual Motion, Execution
    Contract v1.0".
  - Its "Focused Completion & HONOR Physical Proof" instruction (2026-12-03): complete on the accepted basis, not a
    redesign; do not wait for #424; keep both worktrees isolated.
  - No push and no pull request before #424 merges. **Do not merge.**
- **Dependency:** `MAP-RECOVERY-01`, PR #424, **not merged**.
- **Baseline and candidate:**
  - Provisional baseline: `f86e6324bb6aa9cefa62bd08e5e57dfcaec8099b`.
  - Device candidate: `eb9180bc56fb879e90174cc1066412739fbcaf34`.
  - Branch: `map/live-knowledge-motion-01`, in its own worktree.
  - The MAP-RECOVERY-01 worktree was not touched.
- **Not used:** paid AI providers; the private QRE-01 conversation; personal data.
- **Pending Product Owner dispositions, respected:**
  - D2 (the relation-kind copy جزء من / يشمل / مرتبط بـ): not changed.
  - D3 (`QAN-BL-VIS-04`, PEEK scroll reset): not re-owned and not closed.
  - D1 stays with QRE-02.
  - Independent-conversation recall is **not** marked passed.

## 2. The finding behind the design

T-12 §8 refused a Meaning Ignition cue: "the difference between two disclosures is a function of which `TC`s were asked
for, which is the reader navigating".

The disclosure has carried a revision clock since T-03C: `HistoricalRevision {liveHead, worldVersion,
pendingExpiries}`, "authoritative inputs only … the open head evolves with them".

Under `FOLLOW_LIVE` the `TC` is not reader-chosen: it is the Live Head. So two open-head disclosures, read without a
break in the live presence, differ only because knowledge was committed.

Comparing each fact family only with its own last observation, and only forward in revision order, makes the comparison
independent of the order in which depths are read. The client needs nothing new: no migration, API, read or LLM call.

This premise is a **provisional authority claim** (amendment K-1.2). The Product Owner is asked to confirm it. §5 and
§6 give its focused and device evidence.

## 3. Implementation (mobile only)

| File | Change |
|---|---|
| `apps/mobile/src/cosmos/product/knowledge-motion.ts` (new) | `createKnowledgeObserver()`: the eight cases, per-family revision order, interrupts, a WeakSet of pre-break disclosures, and the K-1.2 relation rule (`formedNow`). `knowledgeMotionOf()`: marks and treatments, one per mark |
| `apps/mobile/src/cosmos/product/owners/personal.ts` | The owner observes the held open-head disclosures of `(session, LH, depth)` for every depth. It interrupts on leaving `FOLLOW_LIVE`, on a non-ACTIVE foreground and on failed deliveries. It retains at most 24 items, numbered from ONE process-wide sequence (§7.2). It passes `track` to the scene and puts `motion` on the snapshot |
| `apps/mobile/src/cosmos/product/owner-core.ts`, `index.ts` | `CosmosWorldSnapshot.motion`; exports |
| `apps/mobile/src/cosmos/core/stage.ts` | `SceneInput.track` → `StageLayer.spans`; the digest and the drawing are unchanged |
| `apps/mobile/src/cosmos/core/adapters.ts` | `personalScene(…, track)` |
| `apps/mobile/src/cosmos/skia/prepare.ts` | `prepareStage(stage, movers)`: a playing mark's own atlas and paths |
| `apps/mobile/src/cosmos/skia/parts.tsx` | `MoverDraws`; `RungDraws` children |
| `apps/mobile/src/cosmos/skia/worklets.ts` | the curves and durations |
| `apps/mobile/src/cosmos/skia/CosmosCanvas.tsx` | the `motion` prop (Personal only); the motion clock in the existing frame callback; the playback slots; the hand-over; arriving names fade |
| `apps/mobile/src/cosmos/product/CosmosWorldView.tsx` | passes `snapshot.motion` |
| `apps/mobile/src/integration/runtime/integration-runtime.ts` | `IntegrationSessionRuntime.foreground` (the entry's existing ONE signal) |

`LivingAnalysisMap.tsx` (hash-pinned) is not touched. No file under `apps/mobile/src/motion/`, `map/`, `replay-*` or
`apps/api` changed.

## 4. Synthetic evidence (the existing suites; titles as committed in `eb9180bc`)

The task's own scenario labels are K-2 / E / O. The contract's acceptance IDs are mapped in §5, and no test was renamed
to supply them.

### 4.1 Observer — `cosmos/product/__tests__/knowledge-motion.test.ts`, 32 tests

- **K-2 cases 1 – 8** (9 tests).
- **E-01 – E-13**, the K-3 exclusions, each named nothing (12 tests; E-01 covers load and restart).
- **One treatment per mark** (2 tests).
- **K-1.2** (9 tests):
  - the depths of one revision landing at different times and orders;
  - delayed and out-of-order delivery;
  - existing knowledge first disclosed later (and the relations it brings);
  - a relation of a topic established now to a newly disclosed one;
  - knowledge established before a break;
  - a revision with no change at every depth;
  - several commits between two observations;
  - a reconnection followed by genuine commits;
  - authorization lost during a transition.

### 4.2 Owner over the production runtime — `integration/__tests__/live-knowledge-motion-01.test.ts`, 14 tests

These run over the production store, the ONE projection cache and coordinator, and the real projection client, against
a fixture server.

- **O-01 – O-04:** mount; a topic formed with its span and the camera unmoved; a relation established, revised and
  withdrawn; a rename.
- **O-05 – O-10:** background; a failed delivery; a pin and the return; a remount; a duplicate; retention bounded.
- **K-1.2 and §7.2:**
  - a reconnection with no suppression left;
  - a historical position and the return;
  - a burst beyond 24 in one delivery, with the final knowledge complete;
  - an owner re-created over the same view continuing the ONE sequence.

### 4.3 Renderer

`cosmos/__tests__/knowledge-motion-pixels.test.tsx` has 7 tests, using CanvasKit headless with the device's own parts:

- Tracking changes nothing drawn.
- Preparation loses or duplicates no instance.
- The curves behave as specified (Reduced Motion is opacity only).
- **The rung at rest after the hand-over is pixel-identical** to the rung drawn without motion.
- In flight:
  - formation;
  - a Reading along its tether;
  - a revision returning exactly to rest.

`cosmos/__tests__/knowledge-motion-canvas.test.tsx` has 5 tests:

- An item present at mount is complete.
- An item is drawn on its own on exactly its rungs.
- Shared and Public are never given motion.
- K-1.2: authorization lost while an item plays.
- §7.2: a number the canvas already holds is never played.

### 4.4 Negative controls (in-place revert; each file restored byte-identical; no stash)

| Control | Reverted guard | Fails |
|---|---|---|
| NC-1 | revision order (`later(at, world.at)` → `true`) | E-01, E-03, E-04 |
| NC-2 | pre-break disclosures excluded (`!before.has(d)`) | E-10 |
| NC-3 | in-session establishment (`inSession`) | K-2 case 7 |
| NC-4 | withdrawal only with both endpoints | E-08, E-13 |
| NC-5 | owner: a failed delivery interrupts | O-06 |
| NC-6 | owner: the foreground interrupts | O-05 |
| NC-7 | owner: only `FOLLOW_LIVE` is read | O-07 |
| NC-8 | canvas: the mount baseline | "an item present at mount is complete" |
| NC-9 | canvas: Personal only | "Shared and Public are never given motion" |
| NC-10 (re-run 2026-12-03) | K-1.2 relation rule (`formedNow(a, b)` → `true \|\| …`) | "existing knowledge first appearing … neither are the relations it brings" (1 failed / 46) |
| NC-11 (re-run 2026-12-03) | §7.2 process-wide sequence moved back into the owner | "§7.2 owner identity … continues the ONE sequence" (1 failed / 19) |

## 5. The contract's acceptance matrix (restored, with honest evidence)

**Status words:**
- **PASS** means executed and met.
- **PARTIAL** means met only in part, or met only by construction.
- **NOT TESTED** means not executed.
- **OBSERVED** means a finding outside this task's scope, or outside its authority.

Device runs are named by their recording (§6.3).

### A. Positive knowledge events

| ID | Scenario | Synthetic | HONOR | Status |
|---|---|---|---|---|
| A01 | Genuine new topic | K-2 case 1; O-02; pixels "a forming topic" | r1: travel `THREAD RESOLVE` with its strand `TIE RESOLVE` in one delivery | **PASS** |
| A02 | New committed knowledge in an existing topic | K-2 case 2; pixels "knowledge added" | r2 – r5: `READING RESOLVE` with host `REVISE below:1` at each depth; P4 i=13 | **PARTIAL.** Event and binding PASS. The FAR host indication reads as **dimming, not growth** (§7.3) |
| A03 | Committed semantic correction | K-2 case 3 (2 tests); pixels "a revision" | P4 i=9: the correction left the projection unchanged (3/5/6/6), so nothing moved, correctly. A Reading revise or withdraw on device was **not produced** | **PARTIAL** (synthetic PASS; device NOT TESTED) |
| A04 | New authorized relationship | K-2 case 4; O-03 | r1, r6, r13, r14, r17, r18 (`TIE RESOLVE`) | **PASS** |
| A05 | Relationship kind or direction changes | K-2 case 5; O-03 | r6, r9-b5, r13, r16, r17, r18 (`TIE REVISE`); one current relationship drawn | **PASS** |
| A06 | Relationship withdrawn | K-2 case 6; O-03 | r6, r14, r17, r18: strand removed at once, both topics `REVISE` | **PASS** |
| A07 | Meaningful semantic commitment | coordinated arrival only (M-4) | r1: topic and strand resolve together | **PARTIAL.** No distinct significance trigger: unsupported without a classifier (limitation) |
| A08 | Multiple simultaneous commitments | K-1.2 "several commitments …"; owner burst | r13: 33 writes produced 34 items in 11 deliveries; final picture exact without a remount | **PASS** |

### B. Negative knowledge events

| ID | Scenario | Synthetic | HONOR | Status |
|---|---|---|---|---|
| B01 | Initial load | E-01; O-01; canvas "present at mount" | P3 reopen-map: 0 motion | **PASS** |
| B02 | Application restart | E-01 | P3 force-stop and relaunch: 0 motion | **PASS** |
| B03 | Reconnection | E-04; K-1.2 reconnection (observer and owner) | r10: `/proof/drop` then the next genuine change only | **PASS** |
| B04 | Identical projection refresh | E-03; O-09 | refresh-read control (r9-b3-goto-during-refresh): no item | **PASS** |
| B05 | Duplicate event delivery | E-03; O-09 | not injectable on device | **PASS** (synthetic only) |
| B06 | Entering a deeper rung | E-06 | r8 pinch and double-tap deeper: items only at the arrivals | **PASS** |
| B07 | Pan into an existing region | K-3.3 (a projection request has no viewport); K-1.2 "existing knowledge first appearing" | §9: 16 pans over two runs; observer items equal the arrivals exactly (8 per run) | **PASS** |
| B08 | Historical timeline navigation | E-05; O-07; K-1.2 historical | r9-b5: pinned change not shown, no item; Follow live replays nothing | **PASS** |
| B09 | User rename | E-07; O-04 | no rename on device | **PASS** (synthetic only); device NOT TESTED |
| B10 | Message without semantic change | K-2 case 8; K-1.2 "no change at every depth" | P4: about 18 filler turns, 0 motion | **PASS** |
| B11 | Existing topic revisited | K-2 case 7; K-1.2 "existing knowledge first appearing"; E-09 | not separately produced | **PASS** (synthetic only); device NOT TESTED |
| B12 | Uncommitted or refused analysis | by construction: only committed open-head disclosures are read | the P6 live-call stall (no `COMMITTED` for about 4.5 min) moved nothing | **PARTIAL** (no synthetic refusal test) |
| B13 | Unauthorized relationship endpoint | E-08; E-13; K-1.2 authorization lost (observer and canvas); `personalScene` draws ties only between placed topics | not produced | **PASS** (synthetic only); device NOT TESTED |

### C. Interaction and continuity

| ID | Scenario | HONOR (synthetic in brackets) | Status |
|---|---|---|---|
| C01 | Knowledge arrives during pan | r8 (camera followed the pan, no snap-back); §9 16 pans at once after motion | **PASS** |
| C02 | Knowledge arrives during pinch | r8 pinch honoured; motion never moved the camera (O-02 camera unmoved) | **PASS** |
| C03 | Detail sheet open | r9-b1: sheet opened 371 ms into an arrival; Back closed it (r8) | **PASS.** Observation: "Go to this place" during a knowledge change, §7.4 |
| C04 | Historical position selected | r9-b5 (O-07; K-1.2 historical) | **PASS** |
| C05 | Return to Live Head | r9-b5: Follow live, no replay; the next change moves (seq 45) | **PASS** |
| C06 | Background and foreground | r10, r10b: what changed while away is shown as existing knowledge, and the first live change after return moves (O-05; E-10) | **PASS** |
| C07 | Rapid semantic revision | r13 (latest state wins; final picture exact); K-1.2 | **PASS** |
| C08 | Reduced Motion | r18 (system scales 0, restored exactly); pixels "Reduced Motion is opacity only" | **PASS.** Observation on the pass shape, §7.6 |
| C09 | Arabic RTL | r17 (per-app `ar`; RTL chrome; map not mirrored by design) | **PASS** |
| C10 | Small-screen interaction | HONOR only (1200×2652) | **NOT TESTED.** iOS small-screen is pending with BG-10 |

### D. Regression and boundary

| Item | Evidence | Status |
|---|---|---|
| Replay player, historical names and relationships, camera plan v1.2, export | no file under `replay-*`, `motion/` or the export path changed; full mobile Jest 348/348 suites | **PASS** (synthetic) |
| Shared and Public unchanged | canvas "Shared and Public are never given motion"; NC-9 | **PASS** |
| Topic identity and placement unchanged | pixels "tracking marks changes nothing the stage draws" | **PASS** |
| No additional LLM calls | mobile only; no API, migration or prompt change | **PASS** |
| No unauthorized knowledge exposure | B13 | **PASS** (synthetic) |
| B-11 preserved | §6.4: idle frames during a call equal with and without motion | **PASS** |
| No second renderer or knowledge authority | the ONE COSMOS stage and the ONE projection cache | **PASS** (by construction and review) |
| No animation-owned semantic or navigation decision | O-02 camera unmoved; C01 – C05 | **PASS** |

**Platforms:**
- **iOS simulator interaction (BG-10):** NOT RUN. It needs the iOS gate on the rebased candidate.
- **GitHub CI:** NOT RUN (no push before #424 merges).
- **Real iPhone:** an existing project obligation, not claimed.

## 6. HONOR ALI-NX1 (Android 15) physical proof — 2026-12-03

### 6.1 Identity

| Item | Value |
|---|---|
| Source | `eb9180bc56fb879e90174cc1066412739fbcaf34` (worktree clean at build) |
| Motion APK | `com.qandeel.mobile.lkm01honor` ("QANDEEL LKM01 Motion Proof"), arm64-v8a release, sha256 `eb4ac485e9940ab6d6cc022e2c8cd8b411c866d54e395b79f3aaa110efcc2c68` |
| No-motion APK (§9 baseline and controls) | `com.qandeel.mobile.lkm01nomo`: the SAME source with one build-only line (`motion={snapshot.motion}` → `motion={undefined}` in `CosmosWorldView.tsx`), sha256 `8c63dfea4b6e3bc5874f4c911dca5dd50f480a7dbf4265bd0cefd2e346d5061d` |
| Proof world | a synthetic Session over a disposable local cluster (`:55541`, `lkm01_honor`); a local proof server; the knowledge acts go through the real `0210` writer (`server_record_thread_semantic_knowledge_v1`) as an operator act. No provider was called |
| Observer probe | a mirror of the production Personal owner logs `LKM01_MOTION <epoch> <items>` (ids shortened, no words). Validation only, outside the repository |

Both APKs were installed beside the Product app, never over it.

### 6.2 Device hygiene

- Every recording is normal speed (`screenrecord`, VFR) with an events file in host and device time.
- Invalid runs are kept and labelled `INVALID`; they are not evidence.
- During P7 the system animation scales were set to 0 and restored to the originals: 1.0 / 1.0 / 1.0, verified
  identical.
- The per-app locale was restored to `[]`.
- At close-out:
  - `adb reverse` was removed;
  - the server and the database were stopped (the data is kept for the post-#424 repeats);
  - the phone was left on the home screen.
- Both proof APKs remain installed.

### 6.3 Recordings

All recordings are in `E:/QANDEEL_REPORTS/LIVE-KNOWLEDGE-MOTION-01/recordings/`. Results are in
`honor/run/results.tsv`.

| Recording | What it shows |
|---|---|
| r1 | Formation: a topic and its strand in one delivery |
| r2 – r5 | Growth at FAR, MID, NEAR and ANALYTICAL |
| r6 | Relation revise, withdraw and re-establish |
| r7 | Fact (not drawn), Reading arrival, correction, filler turns |
| r8 | Pan, pinch, double-tap, Overview and Back during arrivals |
| r9-b1 – b5 | Sheet; rail; "Go to this place" and its controls; timeline; pinned and Follow live |
| r10, r10b | Background and foreground; reconnect; a change while backgrounded |
| r11, r14 | CURRENT mode (r14 is the verified re-run) |
| r12, r12b | Commits between reads. The surface was CURRENT, so the observer items are valid but the visual is not Session evidence |
| r13 | Sustained burst on the Session map |
| r15 | "Go to this place" on the no-motion APK, with its control |
| r16 | Hand-over flicker |
| r17 | Arabic |
| r18 | Reduced Motion |

**INVALID runs kept:**
- r8-INVALID-late-gestures;
- r8-INVALID-conversation-surface;
- r9-INVALID-conversation-surface-b (its first step is valid);
- r9-INVALID-goto-missed-edge;
- r10-INVALID-no-commits;
- r15-INVALID-nomo-goto-no-sheet;
- the first §9 motion run (`p9/motion-INVALID-adb-restart`: the host adb server died and dropped the reverse).

### 6.4 Performance and audio (§9): motion vs. no-motion, one fixed sequence

**The sequence:**
1. an idle window during a call;
2. 8 live arrivals, each followed at once by a pan;
3. a burst of 24 writes, one round per projection read.

The sequence ran without screen recording, from an identical starting picture.

| Measure | Motion | No-motion | Reading |
|---|---|---|---|
| Idle frames per 10 s during a call (B-11; 3 windows each) | 74 / 61 / 56 | 52 / 76 / 58 | **equal**: knowledge motion adds no ambient frames |
| Janky frames during arrivals and pans (2 runs each) | 6.5% / 14.1% | 12.3% / 11.9% | no systematic difference |
| Frame p90 / p99 during arrivals | 16 / 32 ms and 19 / 48 ms | 20 / 42 ms and 18 / 42 ms | no systematic difference |
| Burst janky / p99 (run 1) | 15.8% / 36 ms | 21.5% / 42 ms | no motion cost |
| CPU, arrivals phase (run 1) | UI 8.0 s, Render 2.7 s, JS 16.9 s over 64 s (0.99 cores) | UI 11.2 s, Render 3.0 s, JS 18.7 s over 78 s (0.89 cores) | comparable |
| PSS | 508 → 502 MB | 296 → 376 MB | **not comparable**: process age (fresh install vs. a morning-long process) dominates; no growth over the motion run |
| Commit → observer | 149 – 245 ms (8/8, median 228) | inconclusive (§7.7) | no motion-added latency |
| Audio continuity | aggregate `audio_flinger` underrun fields +1; no connection loss | +2; one connection loss in run 2 | no motion-attributable change |
| Hand-over flicker | r16: after each of 5 passes the strand window returns to rest, with no extra dip or spike in the next 0.8 s | — | **not observed** |
| Burst ≥ 24 with complete knowledge | r13: 34 items; final W-F + W-T, T-F withdrawn, exactly as the database | — | **PASS** |

Gesture responsiveness is taken as the frame percentiles during the pans: there is no input-to-photon instrument on
this device. No tolerance was changed.

## 7. Findings

1. **K-1.2 premise:** supported on the device; every device change moved exactly as the database committed it.
   - No false formation was seen on load, restart, reconnect, refresh, filler turns, pans, deeper rungs, historical
     positions or background.
   - The first-read limitation stands (§8.2). Example: a change committed while the app was backgrounded is shown on
     return as existing knowledge (r10b), by design.
2. **CURRENT mode (§7.1 of the instruction).** «All my topics now» is read on entry only (`LivingAnalysisMap.tsx`:
   "read when the person asks for it … never at launch"):
   - **Effect:** a relation established or withdrawn while it is open is not shown, and nothing moves (r11, r14: 20 s
     stale; the Session observer saw each change at once).
   - **Smallest proposal (not implemented; needs Product Owner approval):** while CURRENT is shown, re-read it
     (`currentWorld.refresh()`) when the Session's Live Head advances. That is the same signal the Session owner already
     follows: no new read type, no new event system.
   - **What stays the same:** motion in CURRENT stays out of scope; its world is not open-head-revisioned.
   - **Mode switch:** the return to «This conversation» framed the inspected topic behind the sheet (r14 h3). That is a
     camera matter of the mode switch, not motion.
   - **Earlier apparent strand loss:** the "missing work–family strand" after r12b was this staleness. The surface was
     CURRENT and the evidence was re-classified. A remount and the Session map draw it (g0/g1).
3. **FAR host indication (A02).** At the WORLD rung a topic that gained knowledge dims once (luma −21% in P2, −26% in
   P4), and it reads as dimming, not growth.
   - **Proposal (unchanged):** an upward-only host pass for growth (opacity at or above rest, sub-second). REVISE keeps
     its dim for corrections.
   - Needs Product Owner approval; not implemented.
4. **"Go to this place" during a knowledge change.**
   - **Motion APK:** fails 4/4.
   - **No-motion APK:** fails 3 of 4 conclusive trials, and the no-change control works (r15).
   - **Cause:** the PEEK offers `go` only while its context is fresh (`LivingAnalysisMap.tsx:675`), and the scene is
     rebuilt for the knowledge change.
   - **Classification:** pre-existing, outside this task. It is reported for the map owner, not fixed here.
5. **Live-call stall (P6, not motion).** One exchange recorded a barge-in, never closed, and its USER half was CLAIMED
   but never PERMITted. No turn committed for about 4.5 min, through a socket drop and a new call. Only a server restart
   cleared it. Reported for the live-call owner.
6. **REVISE pass shape on device** (r16, r18; capture-limited).
   - **What the capture shows:** on every pass the first changed frame is already near the deepest point, then it
     recovers in about 0.15 – 0.4 s (full motion; specified 420 ms) or about 0.07 – 0.15 s (Reduced Motion; specified
     280 ms).
   - **What the math says:** the progress math gives opacity 1 at p = 0.
   - **Hypothesis:** the clock starts at registration on the UI thread, while the new prepared mover may reach the
     screen later.
   - **Next step:** not corrected. A frame-exact UI-thread trace is needed first (no speculative correction).
   - **What is clean:** the end of every pass is clean (no flicker).
7. **Delivery cadence (both packages, not motion).** Later in the long proof session the phone issued no projection
   read for 5 – 17 s after some commits. There were no HTTP errors, and both APKs were affected. Reported for the
   live-delivery owner.
8. **TIE REVISE at FAR is subtle** (about −2 to −5% of a strand window). It is legible on a zoomed strand, and easy to
   miss at the overview.

## 8. Limitations (reported, not hidden)

1. **Meaning Ignition as a distinct significance trigger is unsupported.** Formation is expressed through the
   coordinated arrival: a topic, its Readings and its relation resolve together on the frame they are committed.
2. **The first change after a break is shown without motion.** After a background period, a failed delivery, a pin or a
   remount, the first open-head read is a baseline.
3. **Hand-over.** At the end of a playback the marks rejoin their rung's shared paths (one preparation on the JS
   thread). Device: no flicker observed (§6.4).
4. **CURRENT mode** shows no live knowledge change until it is re-entered (§7.2).
5. **Not run:** small screen (C10), iOS (BG-10), GitHub CI, natural real-provider semantics (QRE-02).

## 9. Integration plan (after #424 merges; nothing below is done)

1. Verify the merge SHA of #424 on `main`.
2. Rebase `map/live-knowledge-motion-01` onto it and reconcile the locators against the merged record.
3. Re-run §10, and on HONOR repeat only the proofs the rebase affects (the server and database data are kept).
4. Push and run one coherent CI cycle (including the iOS gate) only when authorized.
5. Open a separate pull request only when authorized.
6. **Merge only on the Product Owner's explicit authorization.**

## 10. Verification (local, on `eb9180bc` + that documentation, 2026-12-03; superseded by §11.9)

| Check | Command | Result |
|---|---|---|
| Mobile Jest (full) | `jest --ci` in `apps/mobile` | **348 / 348 suites; 4324 passed, 3 skipped** (the 3 skips pre-exist), rc 0 |
| Task suites | the four files of §4 | **58 / 58 PASS** (32 + 14 + 7 + 5) |
| Negative controls | §4.4 | NC-1 – NC-9 bit on `b45c938a`; **NC-10 and NC-11 re-run and bite on `eb9180bc`**; files restored (`git diff` empty) |
| Guard contracts | t10 / t12 / t12-product / t12p | **92 / 92 PASS** |
| Task-closure governance | `npm run test:task-closure-governance-contract` | see the commit of this change |
| HONOR ALI-NX1 | §6 | **RUN** on the provisional candidate; P1 – P7 and §9 as recorded |
| iOS simulator (BG-10) | — | **NOT RUN** |
| GitHub CI | — | **NOT RUN** (no push before #424 merges) |

## 11. Final Correction & Bounded Final Completion (2026-12-03) — the current account

### 11.1 Authority, integration and identity

- **Authority:**
  - the Product Owner's "FINAL CORRECTION & COMPLETION AUTHORIZATION" (D-MOTION-01 approved, D-MOTION-02 approved
    LIMITED, D-MOTION-03 disposed, F1 – F3 dispositions);
  - the "BOUNDED FINAL COMPLETION DIRECTIVE" (A03 bounded, the session-less finding carried, the onset closed by one
    trace validation, CURRENT and performance closed on existing evidence, integration onto the verified `main`).
- **Integration:**
  - MAP-RECOVERY-01 is MERGED (PR #424, as a merge commit, `62cd3c7a9ba13a74a065adee05ef1cf75224af36`, verified with
    `git fetch`).
  - The branch's base `f86e6324` is an ancestor of it, so the Motion commits were rebased onto it **without a
    conflict**.
  - Between `f86e6324` and `main` only 12 files changed. They are six PostgreSQL verifiers, two database tests, the
    MAP-RECOVERY-01 record, Current State, Project Map and the backlog: no mobile file and no runtime file.
- **Evidence equivalence (mechanical):** `git diff <device commit> <rebased commit> -- apps` is **empty** for each
  pair:
  | Device commit | Rebased commit | What it is |
  |---|---|---|
  | `fa33f6db` | `e8d5f39e` | Final Correction |
  | `00d4ffea` | `9625b2cd` | F4, first step |
  | `032538a4` | `daab4af0` | F4, the fix |

  So every device proof below stands for the rebased code without a rebuild, and no HONOR test was repeated for the
  integration.
- **APKs of this round** (arm64-v8a release, installed beside the Product app; each from a clean worktree):
  | APK | Source | sha256 |
  |---|---|---|
  | `lkm01-final-fa33f6db` (`com.qandeel.mobile.lkm01final`) | `fa33f6db` | `c6a08d7662f7e1dfa59e069d386c0fdd8e4fbec07b92d20b72feb47696c5f916` |
  | `lkm01-trace-fa33f6db` (`…lkm01trace`) | `fa33f6db` | `f10dc78cab9d6a6b33476461170bd3b387958dc53c963d96ede377b81a2c63e1` |
  | `lkm01-final` (`…lkm01final`) | `00d4ffea` | `7dbfd386329659b88a17552c9e84880c3fbce91f35a480de1fdcfc1dcd06a207` |
  | `lkm01-trace-00d4ffea` (`…lkm01trace`) | `00d4ffea` | `bac6f9834e08196012cf3d4331f96235e6045cd5deae46329e829b66764077ef` |
  | `lkm01-trace-032538a4` (`…lkm01trace`) | `032538a4` | `b56ee84d639b78085f9c474e1ef6ed4a4fe754671e3c9616d8e64dc79f01b7fb` |

  A trace build is the same source with frame logs added outside the repository (`p` prepare, `j` layout, `u` clock
  registration, `f` frame, `o` a mark's look evaluated on the UI thread). It is validation only.
- **The proof world** is unchanged (§6.1): a synthetic Session on the disposable local cluster, with the real `0210`
  writer as an operator act. No provider was called, the private QRE-01 conversation was not opened and no personal
  data was touched.
- **The association path:** for A03 only, the proof server's harness registers a deterministic association provider (a
  proof stand-in for the provider, §11.4). The production prompt, rules, thresholds and architecture are unchanged.

### 11.2 What changed in code (mobile only; `e8d5f39e`, `9625b2cd`, `daab4af0`)

| Change | Files |
|---|---|
| **D-MOTION-01 GROW.** A topic that gained knowledge passes once through a brighter light of its own: its own drawing is laid over itself at `0.5·sin(πp)`, 420 ms, or 280 ms under Reduced Motion. A correction keeps REVISE, and a host with both in one delivery states the correction | `knowledge-motion.ts`, `worklets.ts`, `parts.tsx`, `CosmosCanvas.tsx` |
| **D-MOTION-02 CURRENT freshness.** While «all my topics now» is shown, it is re-read through the ONE controller only when the knowledge of an open-head disclosure (topics and served names, relations and kinds) differs. A refresh asked during a read is coalesced into ONE further read, and the drawing is kept while a read is pending | `conversation/current-personal-world-freshness.ts` (new), `current-personal-world-controller.ts`, `LivingAnalysisMap.tsx` (the follower's attach and detach only) |
| **K-1.4 relations at one revision.** A pair or kind first seen at an already-observed revision is learned silently, a missing pair is not a withdrawal, and only a change between different revisions animates | `knowledge-motion.ts` |
| **F4, the onset.** A delivery's clock is registered from `<MotionStart>`, a passive effect inside the Skia `<Canvas>`'s own React root after the rungs. It is the same registration, moved, not a new timing mechanism | `CosmosCanvas.tsx` |

`LivingAnalysisMap.tsx` changes in two places only: it attaches the freshness follower while CURRENT is shown, and
detaches it after. The file is pinned by the S7-03 and S7-04 contracts. On the integrated head, those contracts (S7-03 criterion 12, S7-04, and S8B-07 CP1-A) reported the change. They are therefore **re-anchored as a declared re-anchor** (previous pin `6762b3d0`, new pin `eacb31b2`), in the precedent's form, citing the Product Owner's approval of D-MOTION-02. Their planted mutations still fail as before, and no Replay surface mounts or reads this composition.

### 11.3 Synthetic evidence added

- **Freshness** (`conversation/__tests__/current-personal-world-freshness.test.ts`, 5 tests): a re-read only on a
  change of knowledge; a same-revision relation; formation and naming; detach; a burst during a read coalesced to ONE
  read, with the latest world shown and the drawing kept.
- **Observer** (`knowledge-motion.test.ts`, +9):
  - growth vs correction;
  - a host with both;
  - seven K-1.4 relation cases: a delayed read, out-of-order reads, history, genuine formation, a same-revision
    correction, a same-revision withdrawal, and no strand moved by a semantic revision.
- **Owner over the production runtime** (`live-knowledge-motion-01.test.ts`, +3): a relation re-read at the same
  revision; **B12** a refused analysis commits nothing and moves nothing; **B12** an analysis not yet committed is never
  read and moves once with its commit.
- **Renderer** (`knowledge-motion-pixels.test.tsx` +1, `knowledge-motion-canvas.test.tsx` +2): GROW is brighter and
  returns exactly to rest in full and in Reduced Motion; a correcting host does not grow; **F4** the clock of a new item
  starts only after its marks' looks run (no part of the pass is skipped).
- **Negative controls** (in-place revert; each file restored byte-identical; no stash):
  | Control | Reverted guard | Fails |
  |---|---|---|
  | NC-12 | the same-revision relation rule (`false && same(…)`) | 3 observer tests and 1 owner test |
  | NC-13 | coalescing of a refresh asked during a read | the burst test and the controller test |
  | NC-14 | refresh on any arrival, not on a change of knowledge | "starting adds no read; … the same knowledge read nothing" |
  | NC-15 | the clock registered from a layout effect (on `00d4ffea`: the host's; on `032538a4`: `MotionStart`'s) | "F4 the onset …" (1 failed / 7) |

### 11.4 HONOR ALI-NX1 recordings of this round

All recordings are in `E:/QANDEEL_REPORTS/LIVE-KNOWLEDGE-MOTION-01/recordings/`, with an events file in host and
device time.

| Recording | Build | What it shows |
|---|---|---|
| r21-a02-growth-final | `fa33f6db` | A02: growth at FAR, the work topic |
| r22-a02-dim-round1 | `eb9180bc` | the round-1 dim, the same topic, camera (crop YAVG 181.255 at rest in both) and step |
| r23-trace-onset | trace `fa33f6db` | the onset trace before F4 |
| r24-current-freshness | `fa33f6db` | D-MOTION-02 on CURRENT |
| r25-four-cases | `00d4ffea` | formation, growth, a session-less correction, a no-knowledge turn |
| r26-a03-reading-revision | `00d4ffea` | A03 through the association path |
| r27-trace-onset-fixed | trace `00d4ffea` | the onset after the first F4 step (not fixed) |
| r28-trace-onset-final | trace `032538a4` | the onset after the F4 fix, full motion (3 passes) |
| r29-trace-onset-final-rm | trace `032538a4` | the same, Reduced Motion (system scales 0, restored to 1.0 / 1.0 / 1.0 and verified) |
| `honor/run/p9/final-00d4` | `00d4ffea` | the §9 sequence (no recording) |

**INVALID runs kept:**
- `r20-INVALID-harness-dispatch-no-commit`: the proof server's dispatch was quarantined (`MAX_ATTEMPTS`) before
  a restart, so no turn committed. The cause was not identified, and the run is not evidence.
- `r26-INVALID-a03-no-fresh-evidence`: the memory-write evaluator skipped the stimulus line, so no evidence was
  created and nothing could associate.

**Incident (device hygiene):** during the first install of this round, a failed `adb install` (a `/e/…` path)
left unguarded taps to land on the launcher.
- **What happened:** they opened the search of the phone's Messages app. Nothing was typed or sent, and it was
  closed with Back ×2 and Home.
- **Response:** the incident is logged in `run.log`, and every later tap is preceded by a focus check of the
  package.

### 11.5 Results

| Item | Evidence | Verdict |
|---|---|---|
| **A02 growth (D-MOTION-01)** | Work-topic crop luma, the same camera and step: <ul><li>round-1 (r22): a −6% step held ~250 ms, then a dim to −26.4% (133.7) and back to 181.5;</li><li>`fa33f6db` (r21): 181.77 → **211.7 (+16.5%)** → 181.88;</li><li>`00d4ffea` (r25): 181.76 → **214.1 (+17.8%)** → 181.98, visible about 400 ms.</li></ul>Only the mark brightens; it never dims, moves or scales | **PASS**. It reads as growth and returns to rest |
| **A03 committed semantic correction** | Path: the stimulus line `قررت أن أطلب المساعدة في ترتيب مهام العمل.` created fresh evidence; the association (`CONTRADICTING`) went through `execute_post_response_hypothesis_update_batch_v1` → `apply_hypothesis_evidence_update_core_v1`.<br><br>Database: Reading `c42c4c11…` `VERSION_ADVANCED v4 → v5`, **in Session**, position 1207, `world_version 43`; its history is kept.<br><br>Phone, 91 s later (§11.7): the app's observer issued `READING c42c4c11 REVISE` with `THREAD:fba86129 REVISE below:1`. **The 90 s recording ended about 1 s before that delivery**, so the pass itself is not on video. The REVISE pass is proven on device for strands (r28, r29) and in pixels for a Reading ("a revision returning exactly to rest") | **PARTIAL**:<ul><li>device event, binding and treatment PASS;</li><li>the frame capture of a Reading's REVISE is NOT TESTED.</li></ul>Bounded disposition: no further attempt in this task (directive §1). The natural-conversation capture belongs to `QANDEEL-REAL-EXPERIENCE-02`, `QAN-BL-MOT-05`'s final acceptance; no new item |
| **The four cases (r25)** | <ul><li>formation: `THREAD:106ad2c9 RESOLVE`;</li><li>growth: `READING RESOLVE` with `THREAD GROW below:1`;</li><li>a session-less correction (`ACTIVE → WEAK`, `transition_hypothesis_v2`): **no motion**;</li><li>a turn with no knowledge: no motion.</li></ul> | **PASS**. The session-less case is correct under `0072` and becomes `QAN-BL-INTEL-09` (§11.6) |
| **A07** | the coordinated formation (r1, r25) | **PASS with the limitation preserved** (D-MOTION-03): no independent Meaning Ignition is claimed |
| **B12** | two tests over the production runtime (§11.3); device: the P6 stall moved nothing | **PASS (synthetic)**; device observation only |
| **K-1.2 / K-1.4** | synthetic §11.3 and NC-12; device: §11.8, arrival 4 (a relation first seen at an already-observed revision was learned silently, and its later withdrawal was stated) | **PASS**, with the residual limits stated in the amendment K-1.4. The minimum authoritative distinction (a relation commit order; a migration) is not made |
| **D-MOTION-02 CURRENT** | r24 (`fa33f6db`; F4 does not touch CURRENT), over ~127 s: 4 reads of `GET /conversation/personal-world` (21 / 54 / 88 / 10 ms) against 139 projection reads:<ul><li>a withdrawal: read ~0.4 s after the Session saw it;</li><li>a spoken turn with no knowledge: no read;</li><li>an establishment: read;</li><li>a burst: 2 reads 3.6 s apart (coalesced);</li><li>a Reading-only change: no read, as specified (§4a knowledge = topics, names, relations).</li></ul>Every screenshot shows the latest authorized state, with an identical camera. A relation recorded at the same revision is semantic-only and is covered synthetically, and NC-12 – NC-14 bite | **PASS (limited, as approved)**. No polling, no motion in CURRENT |
| **F4 onset** | §11.6 | **CLOSED** (resolved inside the task) |
| **C08 Reduced Motion** | r29 | **PASS** |
| **Performance** | §11.8 | no measurable regression; **not claimed zero cost** |

### 11.6 F4 — the REVISE onset: root cause, correction and device validation (CLOSED)

- **Root cause (two layers):**
  1. Reanimated 4.5.1 `useDerivedValue` computes its first value on the JS thread and starts its UI mapper in a
     passive effect.
  2. RN Skia 2.7.0 `<Canvas>` renders its children through a **separate React reconciler root**
     (`root.render(children)` from Canvas's own layout effect). So the movers' passive effects run after the host's.

  A clock registered from the host's effects therefore ran 230 – 395 ms before a mover's look was first evaluated. The
  pass was seen from p ≈ 0.55 – 0.94 (r23 on `fa33f6db`: 230 / 297 / 360 ms; r27 on `00d4ffea`: 391 / 395 ms).
- **Correction (`daab4af0`):** the same registration, moved into a passive effect of `<MotionStart>`, inside the
  Canvas's own root after the rungs. Nothing is drawn, and no timing mechanism is added. NC-15 bites.
- **Device validation (one trace build, one run each):**
  | Mode | Registration → first look | Pass | Return |
  |---|---|---|---|
  | r28, full motion | **2 / 20 / 2 ms** (was 230 – 395). The clock advanced by exactly one frame first, the frame that commits the new disclosure itself (66.6 / 83.2 / 49.9 ms). So the first visible look is at p = 0.16 / 0.20 / 0.12 | Then 16.6 ms frames to the specified minimum (0.451; spec 0.45) | Back to **exactly 1.000** at 420 ms. 4 of 68 frames > 17.5 ms: the three commit frames and one 33 ms drop |
  | r29, Reduced Motion | 6 ms (pass 1 starts at clk 0, opacity 1.000) and 2 ms (after one 50 ms commit frame) | 280 ms, opacity only | Back to exactly 1.000 |

  **Video:** a crop on the revised strand (20×140 at 820,1080) shows rest 150.0, the first changed frame right after the
  commit frame, a smooth descent to 148.1 – 148.3 and a smooth return to 149.9 / 150.0. That is one pass each, with no
  overshoot, no second dip and no hand-over flicker. Reduced Motion is the same in about 0.25 s.
- **Verdict:** correct beginning, smooth progression, return to rest, no hand-over flicker, and Reduced Motion
  confirmed. **F4 is closed.** The single frame before the first look belongs to the new knowledge's own commit; it is
  not a lag of the motion clock. Per the directive, it is not optimized further.

### 11.7 The session-less finding (carried, not redesigned) and delivery

- **Session-less Reading changes:** admitted as **`QAN-BL-INTEL-09`**, owned by `CROSS-TOPIC-KNOWLEDGE-LINKS-01`, with
  the presentation kept for `SEMANTIC-ZOOM-RICHNESS-01`.
  - **Affected:** `transition_hypothesis_v2`; «I see it differently» → `record_understanding_disagreement_v1` (`0134`)
    → `transition_hypothesis_core_v1(…, 'MIXED', …)`; and the PG-02 re-evaluation (`0151`).
  - **Effect:** none of them is ever disclosed to the open Session (the `0072` law). CURRENT and Replay are as the item
    states (derived, not verified on device).
  - **Open:** whether this is intentional history or a missing live-disclosure capability is a Product question, left
    there.
  - **Motion:** correctly shows nothing.
- **Delivery delays:** attached to `QAN-BL-VIS-05`, not to Motion.
  - **A03's 91 s:** the server's establishment backlog held the Live Head at 1207 until call turn 56 was established.
    The same-LH revision then reached the phone only at the next Live Head advance (`/temporal` answers `304` while
    it is unchanged).
  - **~20 s gaps:** recur.
  - **Cause:** Motion acts only on what a read delivered, and is not shown to cause either.

### 11.8 Performance (existing measurements; no new campaign)

**The 7 observer lines for 8 arrivals** (`final-00d4`, `00d4ffea`): each arrival is a relation write followed by a
spoken turn. The server's own log was matched to the probe.
- **Arrivals 0 – 3 and 5 – 7: delivered and moved** — 7 lines. Write → observer took 7.4 – 8.3 s, and 14.5 s for
  arrival 3. The time is the turn's establishment and read, which is **delivery cost**, not rendering.
- **Arrival 4 (`RELATED W–T`, re-forming the tie withdrawn at arrival 2): legitimately silent under K-1.4.**
  - The phone's reads of Live Head 1169 returned 2 relations at 395.02 – 395.08 s.
  - A further read of the **same** Live Head 1169 at 395.16 – 395.19 s returned 3: the write landed between them.
  - The pair was therefore first seen at an already-observed revision and learned silently.
  - Live Head 1170 carried no relation change. Arrival 6's withdrawal of that tie then moved (both topics REVISE),
    which proves the tie was in the phone's knowledge.
  - **Not a lost eligible event, not a Motion defect.** It is a K-1.4 consequence, now stated in the amendment: such a
    relation does not animate at all.
- **Final knowledge complete:** arrival 7's state (T–F `RELATED`, W–T withdrawn) is what the phone holds.

**Rendering:**
| Measure | Round 1, motion | Round 1, no motion | `final-00d4` |
|---|---|---|---|
| Idle frames per 10 s during a call | 74 / 61 / 56 | 52 / 76 / 58 | 69 / 84 / 87 |
| Idle CPU, all threads, per 10 s | 8.6 s | 7.6 s | 10.4 / 9.6 / 10.5 s — **higher; see below** |
| Arrivals: janky / p90 / p99 | 6.5 – 14.1% / 16 – 19 / 32 – 48 ms | 11.9 – 12.3% / 18 – 20 / 42 ms | 13.6% / 20 / 36 ms (1 059 frames) |
| Arrivals: CPU | 0.99 cores | 0.89 cores | ~0.79 cores (107 s over ~135 s) |
| PSS, start → end | — | +80 MB | 296 → 357 MB (graphics 88 → 130 MB); both builds grow over a run |

During arrivals, frames and CPU are within round 1's motion / no-motion range.

**Idle CPU is higher in `final-00d4`, and it is not attributed:**
- the run is unpaired: a freshly installed process, a different Session state, and no no-motion run beside it;
- no code path of this round runs while idle, since GROW draws only during a pass and F4 only moves a registration;
- the idle frame counts are within round 1's range.

Per the directive this is not investigated further; it is reported.
**Zero cost is not claimed:**
- a pass draws its marks a second time for ≤ 420 ms;
- each delivery prepares the playing marks once;
- the observation cost (projection reads) belongs to the map and is unchanged by Motion;
- CURRENT freshness adds reads only on a change of knowledge (4 in ~127 s, r24).

**No Motion defect was found.**

### 11.9 Verification on the integrated head

Local checks, run on the rebased head `8b6ebfc7` and on this documentation, 2026-12-03:

| Check | Command | Result |
|---|---|---|
| Mobile Jest (full) | `jest --ci` in `apps/mobile` | **349 / 349 suites; 4344 passed, 3 skipped** (the 3 skips pre-exist), rc 0 |
| Task suites | the five files of §4 and §11.3 | 41 + 17 + 8 + 7 + 5 = **78**, all passing within the full run |
| Negative controls | §4.4, §11.3 | NC-12 – NC-14 on `fa33f6db`; NC-15 on `00d4ffea` and `032538a4`. The `apps/` trees are identical after the rebase (§11.1) |
| Lint | `expo lint` | **0 errors**. The 121 warnings, including 5 in files this task touches, all come from earlier commits (`git blame`) |
| Typecheck | `tsc --noEmit` | **0 errors**, with a temporary `paths` mapping of `@qandeel/runtime` to this worktree's `packages/runtime`. This worktree's `node_modules` are junctions to an older worktree, so without the mapping the stale types report errors in files this task does not touch. The mapping is removed, and CI installs cleanly |
| Governance and guard contracts | task-closure governance, t10 motion, t12 integration, t12 product activation, t12p | **117 / 117 PASS** |
| Repository contract tests | `node --test tests/*.test.mjs` | **1933 / 1933 PASS** on the committed tree. A first run showed 16 failures:<ul><li>3 came from the proof harness copies (`apps/api/scripts/mr01-*.ts`), which were present during that run and are now removed;</li><li>3 came from the `LivingAnalysisMap.tsx` pin, which is now re-anchored (§11.2);</li><li>10 were the mirror re-runs of those.</li></ul>Each was re-run, and then the whole suite |
| HONOR ALI-NX1 | §11.4 – §11.6 | **RUN**. Only the onset was repeated after the correction (r28, r29); nothing was repeated for the integration |
| iOS simulator (BG-10) and GitHub CI | the pull request | run on the pull request; not claimed here |

### 11.10 What stays open (not this task's work)

| Item | Owner | Note |
|---|---|---|
| `QAN-BL-MOT-05` | this task → `QANDEEL-REAL-EXPERIENCE-02` (final acceptance) | stays open until merged and accepted |
| `QAN-BL-INTEL-09` | `CROSS-TOPIC-KNOWLEDGE-LINKS-01` | admitted here |
| `QAN-BL-VIS-05` | `SEMANTIC-ZOOM-RICHNESS-01` | evidence appended |
| `QAN-BL-NAV-05` | `SEMANTIC-ZOOM-RICHNESS-01` | — |
| `QAN-BL-VOICE-11` | `VOICE-RECOVERY` | production-release blocker |
| K-1.4, the relation commit order | Product Owner | a migration; not made |
| A03, the frame capture of a Reading's REVISE | `QANDEEL-REAL-EXPERIENCE-02` | — |
| C10 small screen, iOS (BG-10) | this pull request's iOS gate | — |

The release blockers and the Stage 8 / Stage 9 obligations are unchanged. Tasks 5 – 10 of the sequence are not started.
