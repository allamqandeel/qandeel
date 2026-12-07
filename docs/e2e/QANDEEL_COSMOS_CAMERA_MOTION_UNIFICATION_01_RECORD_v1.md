# QANDEEL COSMOS-CAMERA-MOTION-UNIFICATION-01 — One Camera Foundation for Live, Replay and Exported Video: Implementation Record v1

**Status:** `CLOSED / MERGED — NOT DEPLOYED — RECOVERY-01 TASK 7: pull request #428 merged as a0e263a3 on 2026-12-07 under
the Product Owner's conditional merge authorization (the reviewed head 6c4093d1, unchanged); the Copy Gate APPROVED, review
L10 ACCEPTED, the iOS World gate exception recorded (§7.3); the post-merge closure change is §13.`

**Lifecycle history (kept as written):** `CLOSED / READY FOR PO MERGE DECISION — NOT MERGED / NOT DEPLOYED (one Draft pull
request; the Product Owner's merge is the acceptance) — RECOVERY-01 TASK 7 (2026-12-06): WP-A, WP-B and WP-C delivered on
one branch; the backlog reconciled (§9); CI evidence for the pushed head is in the final report and on the pull request.`

**Task (2026-12-06):** `COSMOS-CAMERA-MOTION-UNIFICATION-01` — `RECOVERY-01` Task 7, under the Product Owner's "Authorized
Implementation Directive" of 2026-12-06 (baseline `main` `4c4102dc`). Branch `map/cosmos-camera-motion-unification-01`.

- **Backlog:** inherits no item (Task 6's closing change: "Task 7 inherits no item from this task"). It carries Task 5's
  three camera obligations (the [SEMANTIC-ZOOM-RICHNESS-01 record](QANDEEL_SEMANTIC_ZOOM_RICHNESS_01_RECORD_v1.md) §11.5,
  §11.7, §11.8; the Product Roadmap's 2026-12-04 note), dispositioned in §5. None admitted (§9).
- **Not touched:** Task 6; Luna, the OpenAI embedding model, Speechmatics, Gemini TTS; providers, memory, identity, the
  server, migrations; CURRENT / Shared / Public design; `QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`), which stays a
  CRITICAL open release blocker. No model call is added: the camera system costs nothing to run.

## 1. What the person can now do

- **Live (Personal world, during and after a call):** when QANDEEL commits new knowledge — a topic established, knowledge
  added or revised in a topic, a relation between two topics understood — the camera moves calmly to show it, on the
  same curve the Replay uses. A newly understood relation from the topic in view is framed, held so the strand can be
  seen, then followed to the related topic. The person keeps the camera: the moment they touch it, guidance stops; a
  move that waits is offered by a **Guided view** chip; nothing returns to guidance by itself.
- **In-app Replay:** the person can now pan and pinch the COSMOS stage while the Replay plays, pauses or seeks; the
  knowledge shown stays the historical knowledge at that moment. **Guided view** rejoins the guided camera smoothly.
- **Exported video:** draws exactly the guided camera of the in-app Replay — same schedule, same targets, same framing,
  same depth, same relation timing, same labels — and the reader's manual exploration never reaches it. A cross-topic
  relation is now followed to the related topic in the video too; labels no longer appear magnified mid-zoom; at SP
  only the evidence words of the Reading nearest the focus are drawn.

## 2. Authority and design (one foundation, not three engines)

| Concern | One owner | Used by |
| --- | --- | --- |
| The guided path (van Wijk–Nuij, ρ = √2), its ease and duration rule | `apps/mobile/src/cosmos/camera-motion/path.ts` (moved unchanged from camera-plan v1.2) | Replay plan, video executor (through the plan), live canvas (`CosmosCanvas.flyTo`, a worklet) |
| Shot vocabulary and framing (`frameCamera`, `approachCamera`, 56 pt margin) | `camera-motion/shots.ts` (moved unchanged) | Replay plan, live director |
| Knowledge → shots (`shotsForCue`) | `camera-motion/choreography.ts` | Replay plan (historical stage diffs), live director (Task 4 motion items) |
| Live: when a move may play | `camera-motion/live-director.ts` (pure; no clock, timer or network of its own) | `CosmosWorldView` (Personal stage only) |
| Replay / video schedule | `replay-cosmos/camera-plan.ts` **v1.3** | `ReplayCosmosWorld`, `replayFramePlan` → export `frame-executor` / `worker-renderer` |
| Replay manual camera | `replay-cosmos/free-camera.ts` + `ReplayCosmosStage` gestures | in-app only |

- **Supersession.** camera-plan v1.2's private path and framing are retired into the foundation; v1.3 is bit-identical to
  v1.2 wherever no Task 7 rule applies (frozen oracle `replay-cosmos/__fixtures__/camera-plan-v12-oracle.ts`). There is
  one path implementation in the app.
- **Reference-view timing.** The Replay schedule (shot times and durations) is computed once on the 360 × 640 reference
  view; each surface resolves cameras for its own view. App and video therefore change shots at the same presentation
  instants (AC-11).
- **The export cannot see a manual camera.** `replayCosmosViewFrame` takes the in-app override; `replayFramePlan` and
  `replayCosmosFrame` (the export's path) always pass `null`. Structural, and pinned by test.
- **Live uses the owner's canonical acts.** The destination is decided by authority (`owner.step` / `goTo` /
  `focus`); the canvas then flies there along the shared path; the host aim and label anchoring happen once, at the
  destination (S3-R2 focal anchoring preserved). A gesture begin or a settle cancels a fly on the UI thread.
- **Depth ceilings.** Live guides no deeper than THREAD (SESSION and deeper are the person's to enter); Replay and its
  video no deeper than SESSION (as v1.2).
- **Calm.** Live: one cue per delivery (relation established > topic established > revision > knowledge added > other
  relation change), one pending slot (newest replaces older), a 2.5 s calm gap, a 3 s maximum fly, HOLD when the target
  is already comfortably in view. No move while the person reads (an open PEEK, or SESSION or deeper) or under Reduce
  Motion — the chip offers it instead.
- **D-5 / P8 narrowing (recorded).** The chip is shown only while a guided move waits, not whenever the person holds the
  camera: taking the camera changes nothing on screen until guidance has something to show. This keeps the S5-03B and
  COSMOS goldens unchanged.

## 3. Cross-topic scenario (the directive's example)

A real Session-bound Replay can contain a topic first established in another conversation (`0072` lines 2311–2315:
`established_in_session = false`, `establishedSp` NULL) and a relation to it (`0213` lines 246–253: both endpoints present,
anchored at or before the time cursor). Projection authority was **not** widened. When both endpoints are drawn, the
plan frames them (REVEAL_CONNECTION), holds 1.6 s, then follows to the other topic at THREAD (FOLLOW_CONNECTION); the
live director does the same from the motion items. When an endpoint is not drawn in the current projection, no shot is
made — truthfully, the camera holds (tested in both surfaces). Fixture: `replay-cosmos/__fixtures__/cross-topic-history.ts`.

## 4. Historical authority

No cue is derived from anything not disclosed at its own disclosure time: the plan diffs consecutive historical stages
only; `planFutureViolations` is unchanged and asserts every shot's ids are drawn at its start; the Replay manual camera
changes only the camera, never `knowledgeAt(timeline, t)`; the follow shot is scheduled only after the relation's
own commit instant. Tests: `cosmos-camera-motion-replay.test.ts` (future-leak, seek, pause / resume, override isolation).

## 5. Task 5 obligations (dispositioned)

| Obligation (SZR-01 record) | Disposition |
| --- | --- |
| §11.5 rung clip | **Kept.** The guided plan's depth ceiling (SESSION) and the live ceiling (THREAD) sit inside it; no change to the clip. |
| §11.7 Replay evidence selection at SP | **Done.** `evidenceNearestFocus` draws only the `#ev` words of the Reading nearest the focus, once per anchor. |
| §11.8 mid-zoom label framing in the video | **Done.** A label layer far from its own scale rests (`LABEL_LEGIBLE_BAND = 1.5`, `LABEL_REST_RATIO = 3`); before / after frames in the visual evidence. |

## 6. Acceptance-evidence matrix

Evidence classes: **UNIT** (pure logic), **COMPONENT** (React tree, jest), **PIXEL** (CanvasKit-rendered frames in jest),
**PRODUCTION RUNTIME** (the integration composition with the real runtime and FAKE providers), **EMULATOR** (Android AVD),
**iOS SIM** (the iOS gates in CI). NOT TESTED is never counted as PASS.

| AC | Outcome | Evidence | Verdict |
| --- | --- | --- | --- |
| AC-01 | Shared semantics | One path / shots / choreography module used by all three surfaces (§2); v1.2 oracle; plan ↔ executor pixel identity | PASS (UNIT, PIXEL) |
| AC-02 | Five depths distinct | Existing depth suites green (full mobile jest); depth ceilings; `free-camera-guided-ao-sp-rejoin*` frame at AO/SP | PASS (COMPONENT, PIXEL); device: §7 |
| AC-03 | Live free camera preserved | Gesture suites unchanged and green; `guided-fly.test.tsx` gesture-cancels-fly; iOS World Gate P-PAN / P-TAP | PASS (COMPONENT); iOS: §7 |
| AC-04 | Replay manual exploration | `cosmos-camera-motion-stage.test.tsx`, `cosmos-camera-motion-replay.test.ts`; iOS R-FREE-CAMERA | PASS (COMPONENT); device: §7 |
| AC-05 | Guidance never fights | Live: MANUAL holds, gesture cancels fly (UI thread), `onManual` before every act; Replay: manual persists across pause / seek / resume | PASS (UNIT, COMPONENT) |
| AC-06 | Return to guided | Chip → `resume()` (Live); chip → 700 ms rejoin (Replay); `free-camera-guided-ao-sp-rejoin35/70` | PASS (COMPONENT, PIXEL) |
| AC-07 | Knowledge drives live motion | `live-director.test.ts` (14), `cosmos-world-view-guided.test.tsx`, `camera-motion-live-guided.test.tsx` (PRODUCTION RUNTIME); `live-guided-fly-*.png` | PASS (PRODUCTION RUNTIME, PIXEL); real call: §7 |
| AC-08 | Cross-topic reveal | §3; `cross-topic-reveal-follow-{export,app}*.png`; unavailable-endpoint HOLD tests | PASS (UNIT, PIXEL) |
| AC-09 | Focal anchoring | anchor applied once at destination; `label-anchor.test.tsx`; S3-R2 suites green | PASS (COMPONENT) |
| AC-10 | Calm, no reading interruption | calm gap, one slot, HOLD in view, no move while reading / Reduce Motion | PASS (UNIT) |
| AC-11 | Replay ↔ Export parity | executor draws the app's guided frame pixel for pixel through reveal + follow; reference-view schedule | PASS (PIXEL) |
| AC-12 | Seek / pause / resume | `cosmos-camera-motion-replay.test.ts`; existing Replay suites green | PASS (UNIT, COMPONENT) |
| AC-13 | No future leak | §4 | PASS (UNIT) |
| AC-14 | Audio / export preserved | Replay audio and export suites unchanged and green; lane-B golden re-anchored for the declared FOLLOW only | PASS (COMPONENT, PIXEL) |
| AC-15 | No responsiveness regression | Mobile presentation only: no server, runtime, provider or migration change; director pure and O(items) per delivery; fly on the UI thread | PASS (structural + PRODUCTION RUNTIME test) |
| AC-16 | CURRENT / Shared / Public preserved | `guided` passed only on `PersonalStage`; S5-03B / SHARED-VIS / CURRENT suites and goldens unchanged and green | PASS (COMPONENT) |
| AC-17 | Android + iOS | Android emulator: Live guided script, manual control and chip (EN + AR), Replay free camera and rejoin (EN) — §7.1; pinch, Arabic Replay: NOT TESTED on device. iOS: World Gate and Replay gate (R-FREE-CAMERA) in CI — §7.2 | Android PASS (EMULATOR); iOS per CI on the PR |
| AC-18 | Imperfections documented | §8 | PASS |

## 7. Platform validation

### 7.1 Android (emulator, EMULATOR evidence)

Emulator and APK:
- AVD `QANDEEL_API36`, 1080 × 2400.
- APK `cam01-6c86b017` (sha256 `cf6522db…adc65`), built from `852c9d68` plus the validation root.
- The APK was built **before the review fixes of `3989c408`**. Review fixes M2 (label fade during a fly), M3 and L1 are
  not in it; jest covers them.

The validation root (`apps/mobile/src/integration/__validation__/Cam01ProofRoot.tsx`):
- is selected only with `CAM01_PROOF=1`, and the Product route cannot reach it (29 root contracts, 470 / 470);
- mounts the production `CosmosWorldView` with `guided` over the production integration runtime;
- reads a SYNTHETIC in-memory projection, with no network, backend or provider. Every name is marked "(synthetic)" /
  «(تجريبي)».

Script:
1. Three known topics.
2. A established.
3. Knowledge added to A.
4. B ("a personal loss — 1 October", from another conversation) becomes visible.
5. Relation A–B.
6. C established.

Evidence folder: `E:\QANDEEL_REPORTS\COSMOS-CAMERA-MOTION-UNIFICATION-01\emu\run\`.

| Check | Result | Evidence |
| --- | --- | --- |
| Live, timed script (EN): approach A at THREAD; hold when knowledge is added; no move when B appears; reveal A and B with the strand at WORLD, hold, then follow to B at THREAD; frame all at the sixth topic; no chip | **PASS** | `cam01-live-en.mp4`, `en-l0 … en-l5*.png` |
| Live, manual control (EN and AR): a real swipe keeps the camera, no chip; the relation move waits and the chip appears between Back and Overview; tapping the chip plays the reveal and the chip disappears; the next step is guided again | **PASS** | `cam01-manual-{en,ar}.mp4`, `{en,ar}-m0 … m7*.png` |
| Replay free camera (EN): a pan shows the chip; a second pan, a seek while playing and a pause keep it; the chip rejoins the guided camera and disappears | **PASS** | `cam01-replay-en.mp4`, `en-r0 … en-r6*.png` |
| Replay pinch | **NOT TESTED** (adb has no two-finger input; jest covers it) | — |
| Replay in Arabic; Play from paused while the chip is shown | **NOT TESTED** | — |

Limits:
- The Live scene is `CosmosWorldView` alone, without `LivingAnalysisMap`'s rail and chrome.
- The host GPU failed mid-session, so the later runs used a headless SwiftShader emulator: slower, same APK.
- After a manual take, the live follow does not happen. This is by design: taking the camera clears the guided aim.

### 7.2 iOS (CI simulator gates)

- **World Gate** (iPhone 17, en + ar): P-PAN / P-TAP cover the Live free camera. **The Arabic S-LAND follow-up is carried
  here, not waived:** its outcome on this head is reported from CI, as it is, in the final report. The PR #427 exception
  is not reused.
- **Replay gate:** new case **R-FREE-CAMERA** (pan the stage, the Guided view chip appears and survives playback, the chip
  returns to guided and disappears). If the journey's player does not render the COSMOS stage, the case reports NOT
  TESTED — never PASS.
- **Live guidance on iOS:** the proof worlds have no live motion source, so a guided move is NOT TESTED on iOS; it is
  covered by the PRODUCTION RUNTIME jest test.

### 7.3 CI results on the reviewed head `6c4093d1` and the accepted exception (2026-12-07)

Recorded as actual results; nothing here is a PASS unless it says PASS. Evidence and links: the pre-merge comment on pull
request #428 (2026-12-07).
- **API CI:** PASS. **Mobile CI:** PASS (Android and iOS smoke, the fast mobile contract gate).
- **iOS Replay gate:** PASS on iPhone 17 ar, iPhone 17 en and SE/16e en, with **R-FREE-CAMERA PASS ×3**.
- **iOS World gate, SE/16e en:** PASS.
- **iOS World gate, iPhone 17 ar** (job 146221500375):
  - **S-TAP FAIL** — "tap 1 neither opened the detail sheet nor disclosed a deeper depth" (tap 1 at 113,395, still Far).
  - **S-EXPANDED, S-SOURCES, S-CONV-ENTRY NOT TESTED** (they depend on S-TAP).
  - **The Arabic S-LAND follow-up carried from PR #427: PASS** (the sheet expanded in landscape, «تصغير التفاصيل»).
  - Every other case PASS; the XCUITest gesture step `TEST EXECUTE SUCCEEDED`.
- **iOS World gate, iPhone 17 en** (job 146221500397): an INFRASTRUCTURE simulator-boot event; **S-FAR-TAP and S-LAND NOT
  TESTED** ("the Shared Fixture Map World did not open"); the XCUITest gesture step **CANCELLED** at the job's time bound.
  Its other 14 cases reported PASS (S-TAP, S-EXPANDED, S-SOURCES and S-CONV-ENTRY among them); the job is not counted as a
  clean gate pass.

**Targeted verification (the Product Owner's directive of 2026-12-07; GitHub CI not restarted):**
- **S-TAP diagnosis:** the same node core passed in jobs 145803660049, 145967705583 and 146078085788; the screenshots before
  and after tap 1 are identical; Maestro logged `GL pipe is running in software mode` during that tap only. A lagging
  simulator can carry a touch past the tap gesture's 400 ms `maxDuration`.
- **Code against `main`:** the tap gesture and handler are unchanged; the Shared surface never passes `guided`, so
  `takeCamera` / `onGestureStart` are inert there; `beginGesture` only interrupts a fly Shared cannot have; the label
  legibility factor applies only while flying.
- **Targeted Shared jest:** 28 / 28 suites, 326 tests PASS.
- **L10:** the production-runtime test added in §13 (4 / 4 in its file).
- **Android emulator (EMULATOR evidence, not iOS):** a proof build of `6c4093d1` (sha256 `d8a15360…`), the gate's deep link,
  fixture World and node finder: S-FAR-TAP, S-TAP (two taps Far → Mid → Near, then the sheet), S-EXPANDED, S-SOURCES (first
  row «أنت» / "You") and S-CONV-ENTRY all PASS, in ar and in en.

**Accepted exception (the Product Owner, 2026-12-07):** the iPhone 17 ar and en World gate results above, for this merge
only. Scope: the Shared World entry and detail-sheet path on iPhone 17. Branch protection, acceptance criteria and test
coverage are unchanged. **Carried obligation:** the next iOS World Gate run on a change touching the mobile app must show
S-FAR-TAP, S-TAP, S-EXPANDED, S-SOURCES, S-CONV-ENTRY and S-LAND passing on iPhone 17 in both ar and en; recorded under
`QAN-BL-CI-04` (progress note), no new item.

## 8. Remaining imperfections and their disposition (AC-18)

All are non-critical under the directive's §15 stop rule; none is a deferral to a named future task unless stated.

1. **SP marks and roots of other Readings are still drawn** at SP (only their evidence words are limited to the nearest
   Reading). Accepted: the reading space stays legible in the pixel proofs.
2. **The Replay free camera resets when the world unmounts** (leaving and re-entering the player). Accepted: presentation
   only; the guided camera is the default.
3. **FULL scope approaches an old topic at its first disclosure** in a whole-conversation Replay (v1.2 behaviour,
   unchanged). Accepted.
4. **The Replay rejoin runs on the JS thread** (700 ms via `requestAnimationFrame`), not as a worklet. Accepted: brief, and
   cancelled by any new gesture.
5. **Copy Gate — CLOSED, APPROVED by the Product Owner on 2026-12-07:** «العرض الموجَّه» / "Guided view" and their
   accessibility hints (`camera-motion/copy.ts`, 2 rows; its gate constant updated in §13).
6. **Live guidance has no physical-device or iOS run**; a real call that commits knowledge on a phone is the scope of
   `QANDEEL-REAL-EXPERIENCE-02` (already holding NAV-05's live natural call), so no new item is admitted.
7. **Pinch through adb is NOT TESTED** on the emulator (adb has no two-finger input); pinch is covered by component tests.
8. Tuning constants (calm gap, hold, fly cap, comfort margin, label band) are PROPOSED values and may be tuned by configuration.
9. From the independent review (§8.1), accepted as LOW: the Replay label-pass cache keeps one entry per reader anchor
   for the life of the world (L2); a guided act switches `useSteadyEnvelope` to its held mode and a fly started in the
   same render as a focus-line change rests on the previous line until the next act (L3); the fly reads its start on the
   JS thread, so a fly that interrupts a settle can snap a few points at its start (L4); a guided move can land inside
   the 8-point pan activation window (L5, a race settles already had); a Replay gesture re-renders the frame on the JS
   thread (L6, no per-frame budget evidence); the Replay free camera neither springs back to a rung nor is bounded
   (L7); the Replay chip is placed by language, not by layout direction (L8, the CosmosProofRoot convention).
10. **Review L10 — ACCEPTED by the Product Owner on 2026-12-07:** guided acts go through the owner's canonical acts, so the
    T-07 journey and history record them like the person's ZOOM_SEMANTIC / PAN acts. The targeted test (§13) proves they
    are camera acts only (never an inspection or a direct jump, so they never begin or end a journey), Back is exactly one
    depth up, and guidance does not take the camera back.

### 8.1 Independent review

An independent reviewer read the whole diff against `4c4102dc`. **No CRITICAL or HIGH finding.** It confirmed the v1.2
oracle is faithful (diffed against `4c4102dc:camera-plan.ts`), the follow never precedes its step, `planFutureViolations`
covers the new shots, the free camera touches only camera / anchor, no export file can reach the override, and the
non-guided worlds are unchanged. Fixed in this change:
- **M2 — Live labels mid-fly.** The label-legibility rule moved into the foundation (`camera-motion/legibility.ts`, a
  worklet) and the live canvas applies it to every label layer while a guided fly travels; Replay and its video use the
  same function. Live and Replay now look the same during a move; at rest nothing changes (factor exactly 1).
- **M3 — aimed after a refused move.** `playShot` reports whether the canonical camera reached the shot's depth; a
  refused move leaves nothing aimed (`played(shot, ms, arrived)`), so a later correction is not mistaken as shown and no
  follow starts from a topic the camera never reached (new unit test).
- **L1 — stale chip after an owner change.** The chip state is keyed by its director.
- **L9 — loose contract exemption.** The s7-03 contract now requires `.runOnJS(true)` in every gesture chain the stage
  builds (proved to fail when one chain lacks it).
- **M1 — Copy Gate.** Not a code defect: the two rows were PROPOSED and closing the Copy Gate was a merge condition; the
  Product Owner approved them on 2026-12-07 (item 5 above).

## 9. Backlog reconciliation (BG-08)

- **Inherited:** none.
- **Task 5 obligations:** dispositioned in §5 (they were roadmap obligations, not backlog items).
- **Admitted:** none. BG-06 reasons: §8 items 1–5 and 7–10 are accepted imperfections recorded here as dispositions; item 6
  falls inside `QANDEEL-REAL-EXPERIENCE-02`'s existing scope.
- **Unchanged:** `QAN-BL-INTEL-07` (CRITICAL release blocker) and every other item.
- **Index after this change: 148 items; 66 / 10 / 23 / 49 by status, 2 / 77 / 61 / 8 by severity.**

## 10. Declared re-anchors (no criterion weakened)

- `LivingAnalysisMap.tsx` hash re-pinned in the s7-03 and s7-04 contracts (`95c6da28…`): one prop added on `PersonalStage`.
- s7-03 contract: gestures allowed in `ReplayCosmosStage` only, and only through `runOnJS`.
- s8b-07 cp2a1 contract: the Replay gate CASES list gains `R-FREE-CAMERA`, pinned.
- s8b-07 cp2a2 contract: one regex widened to the v1.3 plan's import of the foundation.
- MAP-RECOVERY-01 fidelity test: adds the expected `FOLLOW_CONNECTION#6:B` shot; INTEL-LIVE-01 lane-B golden
  `9e665185…` → `7e1093ca…` (that fixture's relation is now followed).
- `label-anchor.test.tsx`: the anchor-call count 2 → 3 (the destination anchor of a guided fly).
- s7-03 contract, tightened after review: every gesture chain in `ReplayCosmosStage` must carry `.runOnJS(true)`.

## 11. Verification (local; GitHub CI on the pull request)

- **Static checks:** `tsc` (mobile): 0 errors. `eslint` on every changed file: 0.
- **Mobile jest, full run after the review fixes:** 372 suites; 4582 passed, 3 skipped, 1 failed.
  - The failure is `s4-03-proof-world.test.tsx`: it timed out at 5 s while the emulator loaded the host.
  - This task does not touch it (Shared World, `guided` false).
  - Re-run alone it passed 3 / 3, and it passed in the previous full run (372 / 372 suites, 4582 passed).
- **Targeted jest after merging the validation root:** 201 / 201 camera / Replay tests; 5 / 5 live-guided.
- **Root contracts:**
  - full run on `3989c408`: 1973 / 1973 PASS;
  - after the validation merge, the 29 contracts that govern validation code: 470 / 470 PASS;
  - `npm run test:task-closure-governance-contract`: 25 / 25 PASS.
- **Other evidence:** independent review §8.1; Android emulator §7.1; iOS: CI on the pull request (§7.2).

## 12. Not done (by the directive)

No merge by the task itself (the Product Owner authorized it, §13), no branch-protection change, no deployment; Tasks 8–10
not started; no Luna / provider / embedding / memory /
voice / identity change; no new rendering engine, cinematic editor or visual redesign.

## 13. Merge and post-merge closure (2026-12-07)

- **Merge:** pull request #428 squash-merged as `a0e263a3` (parent `4c4102dc`) at 2026-12-07T01:38Z, under the Product
  Owner's "Final Targeted Verification & Conditional Merge Authorization" (Outcome A). The reviewed head `6c4093d1` was
  merged unchanged (Option A): no pre-merge push, no CI rerun. **Independent check of the new `main`:** its tree
  (`67e2f2a4`) is identical to `6c4093d1`'s, so `main` is exactly the reviewed and CI-tested tree. Branch protection
  unchanged (none is configured on `main`).
- **Product Owner decisions:** Copy Gate APPROVED (§8 item 5); L10 ACCEPTED (§8 item 10); the iOS World gate exception
  accepted (§7.3).
- **The closure change itself:**
  - `apps/mobile/src/integration/__tests__/camera-motion-live-guided.test.tsx`: the L10 test — after a guided move, Back is
    one depth up and guided acts are camera acts only (production runtime; 4 / 4 in the file).
  - `camera-motion/copy.ts`: the Copy Gate constant states CLOSED with both rows approved (no copy text changed).
  - This record, the backlog (`QAN-BL-CI-04` progress note, the Task 7 entry and lifecycle row), Current State, the
    Project Map and the Product Roadmap. Backlog count unchanged: 148 items; 66 / 10 / 23 / 49; 2 / 77 / 61 / 8.
- **Remaining validation obligations:** the iPhone 17 Shared World cases (§7.3, `QAN-BL-CI-04`); live guidance on a
  physical phone during a real call (`QANDEEL-REAL-EXPERIENCE-02`); pinch on a device; the Arabic Replay free camera on a
  device. `QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`) stays an independent CRITICAL production-release blocker.
- **Next:** Task 8 — Dynamic Voice Performance with Gemini (the roadmap's VOICE step), not started; it starts only on the
  Product Owner's explicit authorization.
