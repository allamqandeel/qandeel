# QANDEEL S8B-07 — Original Audio Replay, Media Rendering & Distribution: Implementation Record v1

**Slice (2026-12-01, CP2-B, MERGE):** S8B-07 CP2-B — **MERGED through PR #420 as `9820c4e9` (accepted head `e8d4dfdc`, reviewed base `06c6398b`), on the Product Owner's explicit authorization with two scoped CI exceptions — ENGINEERING SCOPE ONLY — NOT CLOSED.** The exact-head results and the exceptions EX-1 (the iOS Replay gate) and EX-2 (the native export simulator job) are recorded in §23.27 as they are; nothing that failed or was NOT TESTED is called PASS. The merge is not product acceptance and not production readiness: no deployment, no hosting, no gate opened. AC-R5 (`QANDEEL-REAL-EXPERIENCE-01`), AC-R3b (Stage 9), a real call and the physical iPhone stay NOT TESTED. S8B-07 is not closed (CP3 is not started). `QANDEEL-REAL-EXPERIENCE-01` is authorized by the Product Owner (2026-12-01) under its own paid-resource authorization and is in preparation (Project Map §5).

**Slice (2026-12-01, CP2-B, CONSOLIDATED CI CORRECTION):** S8B-07 CP2-B — **ENGINEERING ACCEPTED BY THE PRODUCT OWNER — ONE CORRECTIVE PUSH TO DRAFT PR #420 — NOT MERGED — NOT CLOSED.** API CI's two verifier hazards (H2) in `database/verify-migration-0208.mjs` are corrected without weakening any check. The iOS Replay and World gate failures on `79b74467` are diagnosed as the known harness classes `QAN-BL-CI-06` / `QAN-BL-CI-04`, with no product change (§23.26). Merge waits for the Product Owner's explicit «ادمج».

**Slice (2026-12-01, CP2-B, PO ACCEPTANCE):** S8B-07 CP2-B — **ENGINEERING ACCEPTED BY THE PRODUCT OWNER — PUSHED FOR REVIEW — NOT MERGED — NOT CLOSED.** The Product Owner accepted F-1 … F-7 and the corrected acceptance matrix, dispositioned the `late` stamp (`QAN-BL-REPLAY-ERASE-01`, LOW, non-blocking) and authorized one push to Draft PR #420 (§23.25). Merge waits for the Product Owner's explicit «ادمج».

**Slice (2026-12-01, CP2-B, FINAL CORRECTION):** S8B-07 CP2-B — **NOT CLOSED — NOT MERGED.** The Product Owner's FINAL CORRECTION AND TARGETED VALIDATION (F-1 … F-7) is done LOCALLY; local commits only, nothing pushed (§23.24). F-1 is corrected and its Copy Gate row APPROVED; the historical names, V-d and H-R10c PASS on HONOR; the percentage is corrected. AC-R3b (Stage 9), AC-R5 (`QANDEEL-REAL-EXPERIENCE-01`), a real call and the physical iPhone are NOT TESTED.

**Slice (2026-11-30, CP2-B, REPLAY-DIST-01):** S8B-07 CP2-B — **NOT CLOSED — NOT MERGED.** `REPLAY-DIST-01` (M-1 … M-4, migration `0208`) and C-1 are implemented and validated LOCALLY under the Product Owner's FINAL IMPLEMENTATION AUTHORIZATION; local commits only, nothing pushed (§23.23). AC-R3b (`PUBLISHED`, another account, withdrawal after a real publication), AC-R5 (`QANDEEL-REAL-EXPERIENCE-01`), a real call and the physical iPhone are NOT TESTED.

**Slice (2026-11-30, CP2-B):** S8B-07 CP2-B — save, share and publish the finished Replay video — **IMPLEMENTED / READY FOR PO REVIEW — NOT MERGED — NOT CLOSED** on Draft PR #420 (§23). Migration `0207` (not hosted); `QANDEEL_REPLAY_EXPORT_SANITIZATION_V1` on both phones and the server; the proxied checked public upload (control B); the one working copy and its server deadline; the one sheet after DONE (not mounted: no product entry starts an export). **NOT TESTED:** the HONOR session H-1 – H-12, VIS-02 V-b / V-c, the SEI scan of iOS output, on-phone sanitization time and memory (a real HONOR export, sanitized by the reference on this PC, shows no SEI, every metadata tag removed and `mdat` and the decode unchanged: §23.11), physical iPhone. The Copy Gate is PROPOSED. `REPLAY_AUDIO_DISTRIBUTION` stays DISABLED; I-06C refuses. No merge, deployment, hosting or opened gate. S8B-07 is not closed (CP3 stays its own, not started). *(Later the same day, §23.13: the Product Owner's R2 decisions — the Copy Gate CLOSED, 26 rows; D1 and D2 (a) — and G-1, the creator's own path: «إنشاء فيديو» in the Replay Player's bar now starts the export and mounts the sheet. Still IMPLEMENTED / READY FOR PO REVIEW — NOT MERGED — NOT CLOSED.)*

**Slice (2026-11-30, CP2-A.2 closure):** S8B-07 CP2-A.2, continuous Replay video — **CLOSED / MERGED** through PR #419 as `06c6398b`, with the PO's scoped exception (§22.15; BG-08 / BG-09 reconciled in CP2-B's change, as the merge asked).

**Slice (2026-11-29, CP2-A.2 CP-β):** S8B-07 CP2-A.2, continuous Replay video — **CP-β.2 DELIVERED** under the PO's Q-1 – Q-5 (§22.11): the off-thread renderer with raw-render parity **0 px, 14 / 14** against the on-screen frame on HONOR, the native audio fetch, decoded A/V sync **0.00 ms**, cancels in 2 – 27 ms leaving nothing, the native stall stop. **CP-β.3** (`0206`, the server's video-grade audio) and **CP-β.4** (iOS) are open; **iOS NOT TESTED**. No push, migration, deployment or merge.

**Slice (2026-11-28, CP2-A.2 CP-α):** S8B-07 CP2-A.2, continuous Replay video — **CP-α DELIVERED / READY FOR PO REVIEW** (§22.6: SPIKE-03T best candidate K1 at 500 / 400, probe 5 / 6 and stages 4 / 5, the major Arabic weight still open; VG-CP2A frames in Arabic and English with the closing display; READ-01 readability candidates, F2 recommended). **CP-β is not authorized.** No product code, migration, deployment, push or merge. *(The lines below are kept as written.)*

**Slice (2026-11-28):** S8B-07 CP2-A.1 — continuous in-app Replay — **CLOSED / MERGED** through PR #418 (accepted head
`07c32aa8`; PR #417 carried in it) as `3a6384b7`, on the Product Owner's explicit authorization, **with PO-approved
exceptions** (§21.13, "Merge and closure"): the iOS Replay gate's small-iPhone C-SEEK-PLAYING NOT TESTED, the iOS World
gate's iPhone 17 en CANCELLED (5 NOT TESTED), the native iOS audio NOT TESTED, the H-6 residual stalls deferred as
`QAN-BL-MOB-06` with the budgets unchanged, and H-4's acoustic figure an estimate. No deployment; next migration `0206`.
**Next: CP2-A.2, continuous Replay video** (R-4, R-5 in video, R-6, R-8 and the applicable R-7 validation). Its contract
reconciliation is delivered for the PO's review, and its execution is **not authorized**. CP2-B follows. S8B-07 is not
closed. *(The lines below are kept as written.)*

**Slice (2026-11-27):** S8B-07 CP2-A.1 — continuous in-app Replay (R-1 / O-3, R-2 / O-4, R-3 / O-5, R-5 in-app, and the iOS
Replay gate) — **DELIVERED — FINAL VALIDATION DONE — READY FOR THE PO'S MERGE DECISION — NOT MERGED** (§21; §21.13, 2026-11-28: the long message a PO-verified PASS, the end hold §19.2's intentional closing display, H-6 stalls over 50 ms NOT MET and awaiting the PO's disposition, H-4's stage-to-sound figure an estimate from RB-1's calibration, the iOS gate's readout fixed, validation only). The HONOR acceptance session ran on 2026-11-28: H-1 PASS; H-2, H-3, H-4 and H-6 FAIL (§21.10). The Product Owner's correction round (F-1 – F-4, the Replay UI final correction, the H-6 diagnosis) is delivered in this PR (§21.11). The consolidated HONOR re-acceptance ran on 2026-11-28 and the Product Owner ACCEPTED it, after a held-step defect it found was fixed (`5417d12f`); the end-of-part stage hold (H-6, ≈ 0.3 s) is recorded for the PO (§21.12). The CP2-A.1 Copy Gate is CLOSED (§21.5). CP2-A.2
and CP2-B are not started. S8B-07 is not closed. *(The lines below are kept as written.)*

**Slice (2026-11-27, the Product Owner's "RETURN TO REPLAY / SEMANTIC RELEASE BLOCKER"):** Replay development **resumes at
CP2-A** (§20.3: the remaining scope R-1 – R-8 and the next step, CP2-A.1). The unresolved semantic quality
(`QAN-BL-INTEL-07`, CRITICAL) and live TTS capacity (`QAN-BL-VOICE-10`) are production release blockers, not Replay
development blockers. INTEL-LIVE-01 is merged (`11e0702d`). S8B-07 is not closed. *(The lines below are kept as written.)*

**Slice (2026-11-26, INTEL-LIVE-01 CP4):** Lane B's producer (§20) is **ACCEPTED by the Product Owner** (CP3 + R1, head
`755192c5`) and INTEL-LIVE-01's closure (CP4) is delivered — **NOT MERGED** (PR #415); `0205` not hosted. Replay Lane B on a
device stays mandatory in the HONOR Live + Replay proof (§20.1). *(The lines below are kept as written.)*

**Slice (2026-11-26):** INTEL-LIVE-01 CP3 gives Lane B its producer (§20) — **DELIVERED / READY FOR PO REVIEW — NOT
MERGED** (PR #415); `0205` not hosted. *(The lines below are kept as written.)*

**Slice (2026-11-25):** REPLAY-COSMOS-01 RB-2 / S4 + S4-CORRECTION-01 — **MERGED through PR #413 as `aa6fc0c8`** (§18, §19,
§19.9; the tests on the final head `b5acae2a` passed; no deployment; `0201` – `0203` not hosted). The next task is
INTEL-LIVE-01 (`QAN-BL-INTEL-06`); its CP0 contract is delivered for review (§19.9). S5 stays open. S8B-07 is not closed.
*(The 2026-11-24 slice line below is kept as written.)*

**Slice (2026-11-24):** REPLAY-COSMOS-01 RB-2 / S4 — **DELIVERED / READY FOR PO REVIEW — NOT MERGED** (§18; one Draft
PR from `main` at `aed79e7c`; no migration). RB-2 / S3 merged through PR #408 as `9fe16a55` (§16; `0202`, not hosted);
RB-2 / M-2 merged through PR #409 as `aed79e7c` (§17; `0203`, not hosted); RB-2 / S1 merged through PR #405 as `f45400a8`
(§15; `0201`, not hosted). S5 stays open. S8B-07 is not closed.

**Checkpoint:** S8B-07 CP1-B — **MERGED — PR #385 — `a4b30517` — 2026-11-08** (§13). **S8B-07 is not closed.** S8B-07
CP2-A WP0 v0.3.1 is **FINAL APPROVED — NOT APPROVED FOR EXECUTION** (2026-11-09, §14): CP2-A and CP2-B are not started,
and the Technical Spike (R-6) is not authorized. Every voice gate stays `DISABLED`, and the Personal Replay gate has no
open state. Not VOICE LAUNCH READY.

**Post-merge reconciliation (S8B-07 R-5, 2026-11-09; documentation only; no new authority):**
- CP1-B merged through PR #385 as `a4b3051790d6ae6fbf99036d2fdce55d87ddcb7b` (2026-11-08; PR head `1a6dcc21`).
  Migration `0196` is **not hosted**. No hosted resource exists, and no gate was opened.
- The Product Owner's decision on the accessibility testing scope (2026-11-08, §13) was committed on the CP1-B branch as
  `9c0fe867`, after `1a6dcc21`, and was **not pushed before PR #385 merged**. R-5 carries it to `main` unchanged; its
  date stays 2026-11-08.
- The synthetic MP4 device proof of the CP1-B Execution Order was not run in CP1-B: **NOT PROVEN — TRANSFERRED TO
  CP2-A V-I** (§13, the matrix addendum).
- `QAN-BL-MOB-04` and `QAN-BL-MOB-05` stay `CLOSED — TOMBSTONE`; their merge SHA is now recorded.
- The CP1-B banner below is its pre-merge snapshot, kept as written.

*(Pre-merge snapshot, as written at CP1-B's delivery:)* **Checkpoint:** S8B-07 CP1-B — Retained Call Listening & Original Audio Replay Playback (2026-11-07) — **CP1-B DELIVERED
— READY FOR PO MERGE REVIEW — NOT CLOSED** (§13, 2026-11-08; Draft PR #385). On `s8b/s8b-07-cp1b` from `main` at `9eace91d`; **not merged; merge only on the Product Owner's
explicit «ادمج»**. S8B-07 is not closed. Every voice gate stays `DISABLED`, and the Personal Replay gate has no open
state. Not VOICE LAUNCH READY.

**Post-merge reconciliation (K-9, recorded by CP1-B step 0):**
- CP1-A merged through PR #383 as `2beaa7c0`. Migration `0195` is **not hosted**.
- INFRA-07 and the CP1-B final contract approvals (§12 – §12.5) merged through PR #384 as `9eace91d`.
- The CP1-A banner below is its pre-merge snapshot.

*(Pre-merge snapshot, as written at CP1-A's delivery:)* **Checkpoint:** S8B-07 CP1-A — Original Audio Source Truth (2026-11-05) — **CP1-A DELIVERED — NOT CLOSED**.
On `s8b/s8b-07-cp1a` as a Draft PR from `main` at `e9311ca1`, **not merged; merge only on the Product Owner's explicit
«ادمج»**. **CP1-B is not started and not authorized.** S8B-07 is not closed. Migration `0195` is **not hosted**. Every
voice gate stays `DISABLED`, and the Personal Replay gate has no open state. Not VOICE LAUNCH READY.

- **The two stop items of the first delivery are resolved by the Product Owner (2026-11-05), both under option (a)**
  (§9):
  - **S-1:** a declared, exact re-anchor of the S7-04 guard admits only `0195`;
  - **S-2:** the API version decoder admits exactly the V1 and V2 render contracts, with the S7-03 / S7-04 hash pins
    re-anchored as declared.
- No test outside the declared re-anchors (§7) was changed.

## 1. Authority

- **The S8B-07 CP0 package, reconciled and corrected (v1.1, 2026-11-05).** It lives outside the repository:
  `QANDEEL_REPORTS/S8B-07/CP0/S8B-07_CP0_RECONCILED_APPROVAL_PACKAGE_v1.1.md`, with `S8B-07_CP1-A_EXECUTION_ORDER_v1.1.md`.
  CP0 was not repeated.
- **The Product Owner's decisions (2026-11-05):**
  - **D-01(a):** CP3 stays Shared Voice Notes. The Shared / Public Replay Surface is admitted as its own backlog item, with
    no owner invented (§10: `QAN-BL-NAV-03`).
  - **D-03:** Selection-Exact Audio, the full L-1 … L-8 laws, including Whole-Turn Closure; no unselected track is ever
    heard.
  - **D-04:** the Render Contract V2 values and the Source Window Binding Digest. V1 is unchanged.
  - **D-08(a):** source availability is derived live. The I-06D evidence is written by the creator's existing
    reconciliation. It is written at reconciliation, **not automatically when a recording expires or is deleted**, and no
    automatic event is claimed (§6).
- **The CP1-A authorization**, with four mandatory corrections made before `0195` was written (§3).

## 2. What CP1-A delivers

**One forward-only migration:** `database/migrations/0195_s8b_07_replay_original_audio_source_truth_v1.sql`, one
transaction. No earlier migration is changed.

| | What | Where |
|---|---|---|
| A | `replay_render_contract_versions.source_window_binding_digest` (nullable text), plus the binding CHECK. The schema, medium and timing CHECKs are re-created under their own names, keyed on the schema: V1 exactly as in `0102`, V2 the D-04 values. The truth CHECK is untouched, and no row is written. | §1 |
| B | `replay_resolve_source_windows_v1`, the ONE window resolver: metadata only, never a storage key. | §2 |
| C | `replay_derive_source_window_binding_v1`, the canonical binding preimage (package §C.3.1 step 3). | §3 |
| D | `replay_render_contract_digest_v2`, which wraps the byte-identical `replay_render_contract_digest_v1`. | §4 |
| E | `build_replay_render_contract_v1` (forward): an all-text selection is V1 verbatim. An audio selection is V2 only if every window resolves; otherwise it is refused with `REPLAY_RENDER_MEDIUM_UNAVAILABLE` / `0A000`, its cause in DETAIL, and there is no V1 fallback. | §5 |
| F | `derive_replay_version_truth_currency_v1` (forward): a V2 contract is current only while its binding re-derives and its digest commits it. Otherwise it is `RENDER_CONTRACT_MOVED`, which the unchanged finalize answers as `ANALYSIS_CHANGED`. | §6 |
| G | `derive_replay_source_manifest_currency_v1` (forward, from `0155`): an original-audio item whose recording is not readable now is `STALE / SOURCE_UNAVAILABLE`. | §7 |
| H | `replay_lock_source_manifest_v1` (forward, from `0101`): the bound recordings are locked FOR SHARE, ascending, after the units. | §8 |
| I | `resolve_replay_version_audio_plan_v1`, the L-5 plan read, service_role only. It is named `resolve_*` by the `0169` A03 rule: service_role executes only Replay read boundaries named `resolve_`. | §9 |

**What the resolver checks.** For each original-audio item:
- it is a Personal unit of the creator, on a turn whose voice source is the creator's, with an anchor;
- it is selected whole, together with **every unit of its turn**;
- its track matches the turn's role (USER → `USER`, ASSISTANT → `QANDEEL`, a voice note → `NOTE`);
- its recording is readable now (`voice_private.recording_readable_v1`);
- its window is covered. A note is exactly one STORED object, and the anchor is `[0, its recorded duration)`. A call
  window is tiled exactly by STORED segments and recorded gaps: no hole, no overlap, and a discarded range counts only
  through its WRITER_LOSS gap.

**The refusal causes** are internal: `ANCHOR_ABSENT`, `OWNER_MISMATCH`, `TURN_PARTIALLY_SELECTED`,
`RECORDING_NOT_READABLE`, `TRACK_ROLE_MISMATCH`, `NOTE_SHAPE_INVALID`, `WINDOW_WITHOUT_STORED_AUDIO`, `COVERAGE_HOLE`,
`COVERAGE_OVERLAP`. The 0169 wrappers still answer one bounded word: `SELECTION_NOT_SUPPORTED`, or `SOURCE_CHANGED` when
the currency refuses first. No new wire word exists.

**The plan's rows:** `RUN`, `ITEM`, `WINDOW`, `AUDIBLE`, `MIX`, `HELD` (with its exact `elapsed_ms`), `GAP` (clipped to
its window, with its kind), `TEXT`, and `BOUNDARY` (`SAME_RECORDING` with its elapsed time, or `CROSS_RECORDING` with
NULL, i.e. untimed).
- It answers only for the person's own V2 version that is currently available and whose binding still re-derives.
- It asks the ONE availability derivation (`derive_replay_version_current_availability_v1`), never the source currency
  directly. That keeps verify-0155 R05's consumer set exact.
- It returns no key, URL, path or text.

**The API decoder admits exactly the two approved contracts** (S-2 option (a)).
- `replay.service.ts`'s version decoder accepts V1 exactly as `0102`'s CHECKs and V2 exactly as `0195`'s (D-04), value
  for value: the schema, the medium and all twelve policies.
- Any other schema, any mix of the two, and any single policy changed is refused whole (`UNAVAILABLE`).
- The wire keeps its shape: the same keys, and no binding, key, plan or new field. The repository, the controller, the
  types and `0169` are unchanged.
- Proven by `apps/api/src/replay/replay-render-contract-v2.spec.ts` (positive and negative).
- The mobile composite still refuses a V2 version whole (`RENDER_CONTRACT_NOT_HONOURED`) until CP1-B. No mobile code
  changed, and `projection-adapter.ts` keeps its S7-04 hash.

## 3. The Product Owner's four mandatory corrections

1. **The SQL CHECK.** The V2 branch states `source_window_binding_digest IS NOT NULL` as well as the pattern, because a
   CHECK passes UNKNOWN.
   - Shown on PostgreSQL 17: without it, a NULL V2 binding evaluates to `NULL`, which the CHECK would pass; with it, the
     result is `false`.
   - verify-0195 **B1** proves by real INSERTs that the CHECK refuses:
     - a V2 row with a NULL binding;
     - V2 rows with six malformed bindings (empty, prefix only, uppercase hex, 63 hex digits, no prefix, a trailing
       newline);
     - a V1 row with any binding;
     - a V1 row bearing audio;
     - V2 with V1 pacing;
     - V2 claiming exact source text.

   A well-formed V2 row is accepted. The deploy self-assertion also refuses a CHECK without the clause.
2. **Multi-unit turns.** An audio item resolves only when the selection holds every unit of its turn (L-4). Every unit
   maps to the ONE window of its turn, which the plan presents once.
   - No unit is given a time inside the turn, and nothing ties an analytical transition to a word or an instant inside
     the recording (B3, B4).
   - **This binds CP1-B and its Visual Proof Board** (§5).
3. **CP1-B audio boundary safety.** A STORED segment may be wider than the window it covers. The binding and the plan name
   the segment's own clock range, and the window is the bound (B4: window `[1000, 3000)` on segment `[0, 6500)`).
   - The CP1-B worker must cut to the window **after decoding**, and must never let audio before or after the window, or
     from the other track, through.
   - **Recorded as a CP1-B contract constraint** (§5).
4. **D-08 accountability.**
   - **B6:** a finalized V2 version's source becomes `NOT_CURRENT` at the expiry instant. No sweep ran (the recording is
     still `STORED`), no reconciliation ran, and no I-06D event exists. The creator's
     `reconcile_replay_post_finalization_state_v1` then records exactly one `NOT_CURRENT` event.
   - **B7:** the same holds for an early deletion and for a due account erasure.
   - **S2:** the creator's reconciliation is the only writer of an I-06D source-availability event; the sweep and the
     deletion name no Replay; no recording trigger reaches a Replay.
   - The absence of a system writer is **not** read as automatic recording: none exists.

## 4. The laws in CP1-A, and what remains for CP1-B

| Law | In CP1-A (data and truth) | For CP1-B (playback) |
|---|---|---|
| L-1 own window, own track | The resolver binds the track to the role; the plan's `WINDOW` / `AUDIBLE`. | The worker plays only these spans of only these tracks. |
| L-2 nothing unselected; mix only where both are selected | `MIX` is exactly the intersection of two selected tracks' windows. | No other mix. |
| L-3 one recording, one clock | `SAME_RECORDING` has a proven elapsed time; `CROSS_RECORDING` is untimed. No time is computed from `started_at` / `accepted_at`. | No duration claim across recordings. |
| L-4 Whole-Turn Closure | `TURN_PARTIALLY_SELECTED` (raw primitive), and `NOT_WHOLE_MESSAGES` (the wrapper, first). | One window per turn, presented once. |
| L-5 the plan is derived | `resolve_replay_version_audio_plan_v1`. | The worker consumes the plan, never its own. |
| L-6 held time | `HELD` with its exact `elapsed_ms`. | Its presentation and safe-shortening threshold are on the board (package §C.4). |
| L-7 a gap is never filled | `GAP` by kind, clipped. | Never filled, never stitched. |
| L-8 no fabricated audio | No anchor: `ANCHOR_ABSENT`; no row, no V1 fallback, no transcript promoted. | No synthesis, no silence presented as speech. |

## 5. Constraints CP1-B inherits (binding; from PO corrections 2 and 3)

- **C-B1, one window per turn.** Selecting all of a turn's units is the condition for its audio. They play as the ONE
  window of the turn, never repeated.
- **C-B2, no artificial timing.** No timing ties a Living Analysis transition to a word or an instant inside a recording.
  The Visual Proof Board shows the analysis at the turn's granularity only.
- **C-B3, the window is the bound after decoding.** A stored segment may be wider than its window. The worker decodes the
  segment, cuts to `[start, end)` of the window, and lets nothing before or after the window, or from the other track,
  through.
  - A test must prove no sample outside the window reaches the output: a synthetic segment, wider than the window, with
    a marker tone outside it.
- **C-B4, the plan only.** The worker reads only `resolve_replay_version_audio_plan_v1`, plus the object read by the
  plan's recording and segments. It never reads a recording that the plan does not name.
- **C-B5, private only.** As package §C.4: a `REPLAY_PLAYBACK` artifact exists only for the creator's `PREVIEW_READY` or
  `FINALIZED` V2 version; it is streamed `no-store`, and no I-06C relation can reference it.

## 6. D-08(a) — availability and its evidence

- **Availability is derived, live.** `derive_replay_source_manifest_currency_v1` (G), and through it
  `derive_replay_version_current_availability_v1`, answers `NOT_CURRENT` the instant a bound recording is not readable:
  - expired at its instant, whether or not the sweep has run;
  - deleted;
  - under a due account erasure.
- **The evidence is written at reconciliation.** An I-06D `replay_source_availability_reconciliation_events` row is
  written only when the creator runs the existing `reconcile_replay_post_finalization_state_v1`.
  - An expiry or a deletion writes **no** event by itself.
  - Nothing in `0195` writes one, and nothing here claims an automatic event.

## 7. Declared re-anchors (each stated in the PR body)

1. **`database/verify-migration-0183.mjs` A5.**
   - The preview of the A5 fixture is still refused. On `0195` the cause is pinned: the fixture note has no recorded
     duration, so the binding answers `NOTE_SHAPE_INVALID`.
   - Once the note's duration (4 200 ms) is the anchor's end, the same draft is admitted, and only as a V2 contract bound
     to its windows. No V1 row ever bears audio.
2. **`database/verify-migration-0194.mjs`:** "0194 is the last migration" → "exactly 0195 follows 0194".
3. **`tests/intel-04-thread-lifecycle-derivation-contract.test.mjs`:** the same re-anchor.
4. **`tests/s8b-05-live-call-contract.test.mjs`:** the `slice(-7)` list adds `0195`, with its RE-ANCHORED line.
5. **`tests/s7-04-replay-player-navigation-contract.test.mjs`, the "no Replay migration after `0169`" guard** (S-1
   option (a)).
   - `APPROVED_LATER_REPLAY_MIGRATIONS` holds exactly one whole file name,
     `0195_s8b_07_replay_original_audio_source_truth_v1.sql`. It is not a pattern or a prefix, and no future Replay
     migration is admitted. The guard itself is kept.
   - Proof: a new test asserts that the list is exactly that name, that `0195` is admitted, that it is the only Replay
     migration after `0169`, and that `0198_replay_any_v1.sql` is refused with the guard's message.
   - Four new planted cases are refused: `0196_s8b_07_replay_original_audio_source_truth_v2.sql`,
     `0195_replay_shared_surface_v1.sql`, the approved name with a `.bak` suffix, and `0197_REPLAY_render_v3.sql`. The
     existing `0170_replay_player_v1.sql` case still holds.
6. **`tests/s7-03-replay-composite-visual-proof-contract.test.mjs` and `tests/s7-04-…`: the `replay.service.ts` hash**
   (S-2 option (a)).
   - Both pins move from `2a3bdb23…` to `5ea40730…`, each with an `S8B-07 CP1-A RE-ANCHOR` comment.
   - The only change in the file is the decoder. The service diff adds the two contract constants and
     `isApprovedRenderContract`, replaces the `isText` checks of the schema, the medium and the policies with it, and
     drops the now-unused `isText`.
   - Every other pin, the G-1 decode lines, the F-2 scope checks and every other S7-03 / S7-04 guarantee are untouched,
     and both contracts pass in full.
7. **`apps/api/src/replay/replay.spec.ts`, the fixture** (a consequence of S-2).
   - Its version fixture carried V1 values that `0102`'s CHECKs could never store (`qandeel.replay.render-contract.v1`,
     `TEXT_ONLY`, `NONE_V1` …). It now carries the real V1 values, and its one expectation names the same real values.
   - No assertion is removed or weakened. The spec is not pinned by any contract.

**Not re-anchored:**
- **verify-0102 V07:** its insert carries the V1 schema and still fails `medium_check` / `timing_check`. It passes
  unchanged.
- **verify-0103 C04:** passes unchanged.

**One function was renamed:** the plan read was renamed before delivery to meet verify-0169 A03 unchanged (§2 I).

## 8. Verification

**Executed locally,** on a disposable PostgreSQL 17 (port 55441; `0000` … `0195` on a fresh database; synthetic humans;
rows only, no media byte):
- `verify-migration-0195`: **16 / 16** — S1a, S1b, S2, S3, S4, B1 – B9, B4b, R1.
  - R1 is two sessions: a preview holding its recording FOR SHARE makes the owner's deletion wait (`55P03` under a
    700 ms lock timeout). After the commit, the deletion proceeds and the finalization answers `SOURCE_CHANGED`.
- `verify-migration-0100` … `0107`, `0169` and `0183` … `0194` on the `0195` database: **all pass**, with the declared
  re-anchors.
- **Re-run after the S-1 / S-2 corrections**, on fresh clones: `verify-migration-0195`, `0169`, `0183`, `0102` and `0103`,
  all pass. `0195` itself is unchanged since `91472f13`.
- **The contract tests,** on the final tree:
  - every `tests/*.test.mjs` except the forward-safety mirror: **1 753 / 1 753**;
  - the forward-safety mirror (`tests/forward-safety-contract.test.mjs`): **35 / 35**;
  - the Stage 7 contracts `s7-01` … `s7-05`: **159 / 159**. Only `s7-03` (one pin) and `s7-04` (one pin, the guard,
    four planted cases and one proof test) changed;
  - `test:task-closure-governance-contract`: passes.
  - **An environmental flake, shown by independent re-runs:**
    - the first full run, before the corrections, had one QAN-INF-02 failure: it saw another test's live temp directory
      while the suites ran in parallel;
    - run alone, QAN-INF-02 passes 14 / 14;
    - in the final full run it passes.
- `verifier-hazards`: 0 findings.
- **API (jest):**
  - the four Replay suites: **84 / 84**, including the new decoder positives and negatives;
  - the whole API: 6 166 / 6 167 tests, 267 / 339 suites.
  - **Every failure is environmental**, one cause: the local `node_modules` (a junction) has no `openai` package, so the
    72 suites and the one test that load `deepseek-client.ts` cannot compile. None is a Replay suite. CI installs the
    dependencies with `npm ci`.

**Predicted, not executed:** the exact-head API CI and Mobile CI. CI is the authority, and the local PostgreSQL is only a
pre-check. No paid service, provider call, hosted database or device was used.

## 9. Stop items: as raised, and as resolved

- **S-1 — the S7-04 "no Replay migration after `0169`" rule.**
  - **As raised (first delivery, commit `91472f13`):** `0195`'s approved name contains "replay", and the S7-04 rule was
    not among the declared re-anchors. Nothing was changed; the test failed.
  - **Resolved by the Product Owner, option (a):** a limited re-anchor that admits only `0195`. The guard is kept,
    nothing is widened to future Replay migrations, and the proof required is in §7 item 5.
- **S-2 — an exact API decoder.**
  - **As raised:** the decoder accepted any non-empty policy text, and `replay.service.ts` is hash-pinned by S7-03 and
    S7-04.
  - **Resolved by the Product Owner, option (a):** the decoder is tightened to the exact V1 and V2 values. V1 behaviour is
    unchanged, any unknown schema or changed policy is refused, the wire is unchanged, and the phone still refuses V2. The
    hash re-anchor is declared and limited to that change (§2, §7 items 6 and 7), with real positive and negative tests.

## 10. Backlog (BG-05 / BG-06 / BG-08)

- **Worked, not delivered:** `QAN-BL-VOICE-01` (its "Current truth" line for CP1-A).
- **Admitted (BG-06, D-01(a)):** `QAN-BL-NAV-03`, the Shared / Public Replay Surface: `UNASSIGNED`, `MEDIUM`,
  `OPEN — UNASSIGNED`. No owner is invented.
- **Not admitted:** the analytical subject-authority producer (D-07 is not decided in this authorization).
- **Read and left unchanged:**
  - `QAN-BL-ACCT-03`: `0195` adds no relation and no new personal footprint. The binding is a column of a Replay row
    that the `0169` module already erases. It reopens at CP2-B and CP3.
  - `QAN-BL-INTEL-05`: separate, not merged into S8B-07.
  - `QAN-BL-VOICE-02` … `05`, `07`, `08`, `09`.
  - `QAN-BL-PRIV-05`.
  - `QAN-BL-PROD-06` / `08` / `09`: `0195` is not hosted.
- **BG-09:** S8B-07 is not closed. This record carries `CP1-A DELIVERED — NOT CLOSED`, and so do the locators.

## 11. Deliberately not done

- CP1-B: the transient mix, the worker, the player, the board and the Copy Gate.
- CP2 / CP3.
- Any media byte; any mobile code.
- Any gate opened; any retention written; any provider or paid call; any hosted deployment.
- Not reopened: S8B-06 or INTEL-04. Not merged into this task: INTEL-05 or GCR.
- `finalize_replay_version_v1`, `prepare_replay_preview_v1`, `0104` and every I-06C function are not replaced.

## 12. The Product Owner's INFRA-07 decision (2026-11-07): Dedicated Replay Infrastructure & Future Credit Accounting

**What this section is.** A contract and project-map update only. It is not CP1-B and does not implement or authorize
anything:
- no migration, code, gate change, hosted deployment, paid call, Google Cloud resource or merge.

The analysis, the Delta and the open decisions are in the WP0 package,
`E:\QANDEEL_REPORTS\S8B-07\S8B-07_DEDICATED_REPLAY_INFRASTRUCTURE_UPDATE.md`. That file is outside the repository.

### 12.1 The decisions

| ID | Decision |
|---|---|
| INFRA-07-01 | Every Replay operation runs on a **Replay Media Compute Pool**, physically independent of the **Live Voice Compute Pool**: listening to a finished call, preparing and mixing audio, private Replay playback, video rendering and A/V sync, export / distribution files. The Live Voice pool keeps its resources, has absolute priority and hosts no Replay worker. The Replay pool owns its queue and cannot borrow live-call resources. Same-host separation (processes, CPU affinity, a dedicated core) is **not** sufficient. Shared PostgreSQL, object storage, network, background queues and API resources are isolated and proven. Two GCP projects alone prove nothing. **Mandatory acceptance:** under high, concurrent Replay + video-render load, First Audio and live reply speed stay within the approved limits. Insufficient Replay resources → deferred or temporarily refused; **never** Live Voice resources |
| INFRA-07-02 | GCP project `qandeel-replay` ("QANDEEL Replay"; billing "My Billing Account"; Cloud Run Jobs available, none created) is the **proposed** destination. Cloud Run Jobs is a candidate for video rendering, not a final choice for every workload. The current voice project is unchanged |
| INFRA-07-03 | The Dedicated Replay Compute Pool is an **architectural condition**, with no fallback to Live Voice hosts. It supersedes the WP0 proposal of CPU affinity or a dedicated core on the same host (A-5) |
| INFRA-07-04 | No Replay starts during a running call. After the call, a Replay can be made while the original recording exists and is valid. The original audio matches the map's historical image. The established time boundaries are used, with no per-word timing. The final video needs A/V sync and device playback tests. CP1-A Source Truth and Whole-Turn Closure are unchanged |
| INFRA-07-05 | Confirmed, not a change: the three destinations (§9.3 of the [Voice Runtime contract](../voice-runtime-v1.md)). **No automatic expiry of the final video** because of time or the source's expiry. The phone copy is the user's; the external copy also follows the receiving platform, and QANDEEL claims no control after delivery; the published copy follows Public World privacy, withdrawal, deletion and permissions. Processing files are not the final video and stay under their cleanup contract. No maximum Replay duration is set: it needs its own decision from CP2's measurements and cost |
| INFRA-07-06 | Stage 9 (future planning): Replay joins the unified Credit balance ([Project Map](../../QANDEEL_PROJECT_MAP.md), unified credits). Not implemented, and no price set |

### 12.2 How the earlier texts read with it

- **D-C1** (S8B-01 record §10.9) and §9.2 of the Voice Runtime contract: "a resource-bounded background worker inside the
  existing architecture". INFRA-07-01 **tightens** "runs apart from the Voice Gateway's process" into separate compute
  pools. One codebase with deployment roles, one database and one PostgreSQL job table keep "no second Replay engine and
  no microservice". No Controlled Amendment is needed.
- **Hosting:** "Backend V1: Railway" is a recommended baseline, not frozen (the Foundation Freeze lists deployment sizing as
  configurable). A Replay pool on GCP is a deviation recorded for `HOSTED-DEPLOY-01`.
- **Confirmed by the Product Owner on 2026-11-07 (§12.4):**
  - (P-6) a delivery not completed when its source expires fails (PO decision 10), so only a delivered or published video
    is the never-expiring final video;
  - (P-7) GCR-01's "bounded spending" read as planned, credit-backed, monitored spend.
- **CP1-B's own WP0 decisions P-1 … P-5** are in the WP0 package, and were decided on 2026-11-07 (§12.4):
  - the Replay Media Service;
  - V-24a / V-24b;
  - the Replay DB role;
  - the watchdog;
  - the resource columns.

### 12.3 Backlog

Nothing is admitted or tombstoned by this documentation change. The hosted two-pool proof (V-24b) and the GCP resources
are residue for CP1-B's closing change to admit under BG-08, with `HOSTED-DEPLOY-01` / GCR-01 as candidate owners.

### 12.4 The Product Owner's approvals (2026-11-07)

Status: `S8B-07 INFRA-07 — PO DECISIONS RECORDED — READY FOR FINAL CONTRACT REVIEW`. Documentation and decision recording
only.

| # | Decision | Recorded as |
|---|---|---|
| P-1 | Every Replay media, control and streaming route runs on the Replay Media Compute Pool. The Live API keeps only the finished-call read | **APPROVED** |
| P-2 | V-24a before the CP1-B merge. V-24b, true isolation on two independent environments, before any hosted Replay deployment or any gate opening. It is re-run with video-render load at CP2-A | **APPROVED** |
| P-3 | The Replay PostgreSQL role: `CONNECTION LIMIT` 10, `statement_timeout` 5 s, `lock_timeout` 1 s, `idle_in_transaction_session_timeout` 10 s | **APPROVED AS INITIAL VALUES**, reviewed by measurement; not permanent growth limits |
| P-4 | No Replay violation watchdog in the Live API or on call servers. Monitoring is an independent party that uses no Live Voice resource, detects the Replay pool's own failure, raises an alert, and does not depend only on a worker that may stop | **APPROVED WITH CHANGE** |
| P-5 | Content-free resource data per Replay job for Stage 9 | **APPROVED** |
| P-6 | A delivery not completed before its source expires fails. A delivered or published final video does not expire because the source did; privacy, deletion and withdrawal still apply | **CONFIRMED** |
| P-7 | A disciplined economy is cost planning, measurement, Credits and monitoring, not a hard spending cap that stops Replay for customers with credit | **CONFIRMED** |
| new | A mandatory Cloud Run HTTP Range streaming test, V-35:<br>- Range resume with no lost and no duplicated audio;<br>- the end of a request, a network loss and a reconnect;<br>- no single non-resumable request for a whole recording;<br>- authorization on every new request;<br>- the stop at the source's end (V-32);<br>- no unauthorized audio copy on the phone.<br>A minimum instance count is not treated as a fix for the request timeout | **RECORDED** |

**Binding separation:**
- Live Voice priority is absolute.
- No Replay worker, video rendering or Replay monitoring runs on a call server.
- There is no fallback.
- PostgreSQL, the object store, the network and the queues are protected.
- `qandeel-replay` exists and is billed, with no Job.
- No hosted resource is created by this decision.

**Consequences in the WP0 package** (outside the repository; the Delta is in
`E:\QANDEEL_REPORTS\S8B-07\S8B-07_DEDICATED_REPLAY_INFRASTRUCTURE_UPDATE.md` §14):
- the same-host DEDICATED / SHARED modes and live-call yield are withdrawn;
- transient keys use a Replay-owned erasure ledger, so the shared `media_erasure_queue` and its CHECK are untouched;
- a scheduled `REPLAY_WATCHDOG` deployment and managed alerting replace the API-side watchdog;
- the tests V-35 (streaming) and V-36 (independent monitoring) are added.

**Not approved at that point** *(approved in §12.5, except the CP1-B start)*:
- CA-07B-1's final text;
- the Copy Gate R1.1;
- the D-06.7 final values and their proof;
- the D-05.7 sample;
- the CP1-B implementation start.

Nothing is admitted or tombstoned here. §12.3 stands, and the hosted alert policies join the V-24b residue it names.

### 12.5 CP1-B final contract approvals (Product Owner, 2026-11-07)

**Status:** `S8B-07 CP1-B — FINAL CONTRACT APPROVALS RECORDED`.
- After the final review of R5.1, the Product Owner approved the six decisions below. They are recorded as approved,
  with no edit.
- The full texts are in the WP0 package, outside the repository:
  - `E:\QANDEEL_REPORTS\S8B-07\CP1-B\S8B-07_CP1-B_FINAL_PO_APPROVAL_SHEET.md` (§0 records the approvals);
  - the contract `CP1-B_MEDIA_RUNTIME_CONTRACT.md` §20;
  - the copy `CP1-B_COPY_GATE_R1.1_FINAL.md`.

| # | Decision | Status |
|---|---|---|
| 1 | **CA-07B-1** (sheet §2.3 / §2.4, with §20 in sheet §2.6 as corrected in R5.1, and every added test: V-27 (h), V-31 (l) … (t) including s1 / s2 / s3, V-35 (8) … (10)):<br>- readability ends with the source, absolutely;<br>- the in-stream cut follows A-2;<br>- physical deletion is asynchronous, due at the first end, with a 120 s **target** under healthy operation, so a **target** within 1 hour of creation, not a guarantee;<br>- misses are recorded and retried;<br>- continuation across the 58-min cap, on at most two live generations, enforced by the single write path;<br>- no extension of the source's retention | **APPROVED AS FINAL** |
| 2 | **HC-1 … HC-5:** acceptance criteria for the hand-over (no lost samples; no audible stop) | **APPROVED** as binding criteria, **not** as passed tests |
| 3 | **Copy Gate R1.1:**<br>- all 28 rows;<br>- CL-11 without its final full stop: «تسجيل هذه المكالمة غير متاح» / "This call's recording isn't available";<br>- the operational mapping (`NONE`, `LIVE_CALL_ACTIVE`, Range resume, continuation) onto existing rows, with no new row | **APPROVED** |
| 4 | **D-06.7:**<br>- First Audio ≤ +25 ms p50 / ≤ +50 ms p95 against a matched baseline, as medians of ≥ 3 interleaved repetitions;<br>- V-24a before the CP1-B merge;<br>- V-24b on two independent compute environments before any hosted Replay or any gate, re-run at CP2-A | **APPROVED** as a binding performance criterion; its proof is still required |
| 5 | **D-05.7 option (b):**<br>- no new UI sound asset now;<br>- the visual frame, the screen-reader announcement and the pacing line are kept;<br>- the future sound improvement is FI 020 in the local Future Improvements log (recording is not an authorization) | **APPROVED** |
| 6 | **G-6:** the (a) recommendations of D-02 … D-02.4 (with `readable_for_ms`), D-05.1 … D-05.6, D-06.1 and D-06.3 … D-06.6, and the later architectural decisions | **CONFIRMED AS WRITTEN** |

**Consistency corrections applied in the WP0 package (R5.1):** K-1 … K-8, K-10, K-11 (sheet §6.2). K-9 (the CP1-A
post-merge wording of the locators) stays with CP1-B step 0, as the approved execution order sets.

**Not authorized by this section:**
- CP1-B, any code, and migration `0196`;
- any Google Cloud or other hosted resource;
- any gate change;
- any merge without the Product Owner's «ادمج».

## 13. CP1-B — Retained Call Listening & Original Audio Replay Playback (DELIVERED, 2026-11-08)

**Status:** `CP1-B DELIVERED — READY FOR PO MERGE REVIEW — NOT CLOSED` (Draft PR #385). S8B-07 stays open: CP2-A and
CP2-B are not started and not authorized.

**Status after the merge (S8B-07 R-5, 2026-11-09):** `S8B-07 CP1-B — MERGED — PR #385 — a4b30517 — 2026-11-08`. The
line above is the pre-merge status, kept as written. S8B-07 stays open; CP2-A and CP2-B are not started (§14).

**Authority:**
- The Product Owner's execution authorization (2026-11-07), after PR #384 merged as `9eace91d`.
- The approved WP0 package, contract version **R5.1**, outside the repository: `E:\QANDEEL_REPORTS\S8B-07\CP1-B\WP0\`.
  - A frozen copy with checksums was taken at the start: `…\CP1-B\frozen-R5.1-at-cp1b-start\`.
  - Where texts differ, the later approved decisions bind: INFRA-07 and R5.1 over the earlier drafts.
- The six decisions of §12.5.

**CA-07B-1 recorded as FINAL (step 0):**
- The binding texts (approval sheet §2.3 / §2.4) are the new §6 of the
  [S8B-01 Controlled Amendment](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-01_VOICE_RUNTIME_CONTROLLED_AMENDMENT_v1.0.md), with the continuation rules of WP0 contract §20. The §2 effect table
  gains the row CA-07B-1 → S8B-07 CP1-B.
- The two narrowed lines stay verbatim, each with a pointer:
  - `docs/voice-runtime-v1.md` §9.1;
  - the S8B-01 record §10.3, the listening row.
- **It binds from CP1-B's merge.** Until then, nothing in it is in force.
- **The board's A9 note** (outside the repository; not a UI string and not a Copy Gate row) is corrected to CA-07B-1
  point 2, with no visual change: a released file is never reused. The Addendum §6 reading "the next tap within the cap
  reuses it" predates R5.1, and is superseded by it.

**Steps (WP0 Execution Order §2; each green before the next):**

| Step | Content | State |
|---|---|---|
| 0 | Documentation first (this section, K-9, CA-07B-1 FINAL) | done in this change |
| 1 | Migration `0196_s8b_07_transient_media_v1.sql` and its verifier on a disposable PostgreSQL 17 | done locally: `verify-migration-0196.mjs` 31/31 on a disposable PG17, earlier verifiers re-anchored (each re-anchor named); not yet run in CI |
| 2 | Media worker, reaper and watchdog (`REPLAY_MEDIA` / `REPLAY_WATCHDOG`) | done locally: `apps/api/src/replay-media/` (API jest 344 suites green), `prove-0196-media-worker.mjs` 21/21 on a disposable PG17 with the pinned ffmpeg 9.0.2 and the in-memory store (60-min listening file 34.8 s against the 128 s D-06.5 cap); the rclone S3 run and the BtbN pin run only in CI; not yet run in CI |
| 3 | Replay Media Service (the five routes, bounded Range responses) | done locally (details below): `replay-media-service.main.ts` under `REPLAY_MEDIA` / `REPLAY_POOL` only; API jest green; `prove-0196-media-service.mjs` 15/15 on a disposable PG17 with the in-memory store; `verify-migration-0196.mjs` 32/32 after the step-3 amendment; the rclone S3 run and the PostgREST proof (`prove-0185`) run only in CI; not yet run in CI |
| 4 | V-24a First Audio isolation (not a proof of pool separation) | done locally (details below): `prove-0196-first-audio-isolation.mjs` on a disposable PG17 with the in-memory store, 3 interleaved repetitions per mode, D-06.7 PASS for M0 and M1_SHIPPED in each full run; `verify-migration-0196.mjs` 33/33 after the step-4 amendment; the rclone S3 run (with the store upload probe) runs only in CI; not yet run in CI. **Not V-24b.** |
| 5 | Mobile | done locally (details below): `apps/mobile/src/original-audio/` and the Replay player's clock port; mobile jest 3 447 / 3 453 green (the 6 failures are the same at the step-4 head, locale-dependent on this machine, not caused here); `tsc` clean; `expo lint` 0 errors (no warning in a changed line); the S7, S8B-03 / 04 / 05 / 06 and CP1-B root contracts green; not yet run in CI. **HC-1 … HC-5 are not proven by these tests** (step 6) |
| 6 | Device proof (HONOR and the iOS Simulator) | done (details below, "Step 6 results" and "The final matrix"): HC-4 calibrated (re-run at volume 4 / 16); the §20 hand-over amended by CA-07B-2 Decisions 1 – 5 after HONOR proved the R5.1 standby path cannot meet HC-1 / HC-2; HC-1 … HC-3 at 24 switches PASS (r7, Decision 5); HC-5 PASS (the 24 switches and the real ≈ 61-minute session on r11); F-1, F-5, F-7, F-8 and F-9 fixed and re-proven on the device (r7 – r11). A new voice note, a live call during listening, TalkBack and Arabic run on HONOR at the Product Owner's approval (2026-11-08). **Not proven / deferred:** TalkBack's spoken RA-15 / RA-16, and iOS VoiceOver (a real device) |

**Step 3, what it adds and what it changed (each change declared in the PR body):**
- **The service.** The five routes of contract §6 and `/health` (§18.3), on the Replay pool's own HTTP process. It
  reaches PostgreSQL only as `qandeel_replay_media` (a LOGIN of that role itself) and verifies the bearer with the
  API's own `SupabaseAuthGuard`. Every answer is `Cache-Control: no-store, private`, a refusal too, and the audio
  never carries a Content-Disposition. The in-stream termination follows §15: the `serve_until − db_now` timer, the 5 s
  re-check with its 2 s fail-closed budget, and destroy, never end. Each response is capped at 10 min (§19); the cap can
  only be lowered.
- **V-32, server part,** measured on PG17 with a client reading at ≤ 16 KiB/s:
  - (a) owner deletion, (c) release, (d) account erasure, (e) the version leaving CURRENT, (g) a release through
    instance A while the stream is on B: destroyed 3.4 – 3.6 s after the commit (bound ≤ 7 s).
  - (b) a known end: destroyed 0 – 15 ms from `serve_until` (bound ± 1 s).
  - (f) a re-check held by a lock, or its connection killed: destroyed (fail-closed).
  - Every cut: no write after the termination instant (an instrumented counter on the response), bytes received below
    the file size, and the next Range answered 404. Under (f) the source is still readable, so the next Range is 206.
  - (h) the control: every byte, with 11 – 13 re-checks answered true.
  - The cut is one point of the 5 s period. For a commit, the analytical worst case is one period plus the check's own
    answer, inside the 7 s bound.
- **V-35a, server parts:**
  - a request timeout, two network drops and an instance restart mid-response: each read resumed with Range to a
    byte-identical file;
  - every answered request re-ran `server_read_transient_media_v1`;
  - a 60-minute file, with the cap lowered to 1 s: 16 bounded responses;
  - the source ending between two Range requests: the second is refused.
  - The phone parts (exact played position, ≤ 3 resumes per minute, no local file) are step 5.
- **V-31 (API) and V-34 over HTTP:**
  - parallel POSTs of one command: one `artifactId` and one ledger row;
  - a reused command: `409 {outcome: COMMAND_REUSED}` and nothing else;
  - a live call: `409 LIVE_CALL_ACTIVE` for listening and for playback, nothing created; once the call has ended,
    allowed.
- **`0196` amended (forward, before any merge or hosted apply):** `voice_private.transient_unavailable_reason_v1` gives
  the PROVEN reason of §0.4. It is EXPIRED or DELETED only when every unreadable source proves that same cause, and
  null otherwise (an account erasure is not a proven cause). It is carried by the set rows, by the refusal's DETAIL and
  by `server_check_transient_media_v1`. A new verify-0196 scenario, V30, proves it.
- **F-1 narrowed (contract §0.3):** the Voice Media object route serves `NOTE` only, and a call track answers 404.
  - **Re-anchored, declared:** `prove-0185` V09's two call-track reads now expect 404. The stored bytes are checked in
    the bucket itself, and "stays readable" is checked through `recording_readable_v1`.
- **The finished-call read v2 (`0196` G):** the API's history page reads `server_read_session_finished_calls_v2`. The
  page now carries `recordingStatus`, `availableUntil` and `unavailableReason`, fail-closed to `UNAVAILABLE`.
  - **Re-anchored, declared:** the conversation spec's repository test names v2.
- **PROD-SEC-01 SEC-A:**
  - The five routes are classified in the one route census (`AUTHENTICATED`; no new class), and the service carries
    the same global rate limit (`HttpSecurityModule`).
  - The census spec reads both applications. They share only the probe, `GET /health`.
  - V-33's static check now reads route decorators, because the census names the routes as data.
- **Deferred to step 5:** the phone's Replay media base URL (configuration, no secret) and `BUSY` under placement `NONE`.

**Step 4, V-24a (INFRA-07 P-2, D-06.7) — NOT A PROOF OF POOL SEPARATION:**
- **What it is.** `database/prove-0196-first-audio-isolation.mjs` runs the approved S8B-05 CP3 harness
  (`apps/api/scripts/s8b-05-cp3-live-analysis-proof.ts`, fake providers with their seeded latencies, 68 exchanges per
  mode) for M0 and M1_SHIPPED, in the order B1 L1 B2 L2 B3 L3: a baseline with no Replay load, then the same harness
  under the Replay load, three times. Every run in one session on one machine, with one database. It is a local
  isolation measurement on a shared machine; it is **not** V-24b, and not a proof that the pools are separate hosts.
- **The load (L runs).** A separate process, `prove-0196-first-audio-isolation-replay-load.mjs`, started behind the
  shipped guard `assertReplayPoolProcess('REPLAY_MEDIA')` and connected as `qandeel_replay_media` itself, with its whole
  CONNECTION LIMIT of 10 (two service instances 3 + 2, two workers 2 + 2, the watchdog 1):
  - two Replay Media Service instances (the shipped module, the global rate limit on, bound to 127.0.0.1);
  - two media workers at the D-06.1 maximum (concurrency 2 each) with the pinned ffmpeg 9.0.2, the reaper, and the
    watchdog every 10 s (deployed: 60 s);
  - 38 simulated people, each its own loopback address and two request loops on two subjects of their own (the D-06.4
    per-person bound): sealed 10-minute and 60-minute calls and Replays of a 6-minute call. Each loop requests, polls,
    reads the whole file in 1 – 3 Range responses at full speed, then DELETEs. That is 76 sets wanted for 32 queue
    places, so the queue stays at its bound and `BUSY` is answered. The loops retry `BUSY` and poll every 250 ms, far
    above a phone, which shows CL-05 on `BUSY` and checks status every 10 s while playing (contract §15.2);
  - one listener at natural speed (64 KiB/s) on a 60-minute file, cut and resumed with Range every 5 s.
  - Every path ran: preparation, mixing, streaming, Range, the definers, the store and the erasure.
- **Saturation is asserted, or nothing is compared (V24A-1).** Each L run: `BUSY` > 0, 24 ≤ pending ≤ 32, workers
  busy at their bound ≥ 70 % of samples, ≥ 8 Replay sessions, the watchdog ran, erasures happened; each B run: no
  Replay session.
- **Placement and no fallback (V24A-2, V24A-3).** Sampled every 500 ms from `pg_stat_activity`: at most 10 Replay
  sessions, no unnamed and no foreign-named session of the Replay role, no other role calling a transient definer, and
  no live session waiting on a lock held by a Replay session. After the last L run the pool is killed with SIGKILL and
  work pending: 15 s later no Replay session exists and no job changed state or lease (no other process took it).
- **The rate limit and the 10-minute cap (V24A-4, step 4 point 4).** The natural listener's response is cut every 5 s
  and resumed with Range from the exact byte, as at each 10-minute response cap (the cap itself is unchanged), so a
  resume is measured under the load. Asserted in every L run:
  - no 429 and no refusal for the natural listener;
  - no phone's read of a READY file refused (every read and Range part answered 200 / 206; counted per route, so a
    refused read cannot hide among admission's `BUSY`).

  The rate limit is per client address (a phone is one address). The 10-minute cap ends a response, not the playback,
  and the step-3 proof already shows the byte-identical resume.
- **Results of the final run (local-r4, on the committed code; Windows 11, i7-11850H, 16 logical CPUs, 31 GiB, PG17, the
  in-memory store).** Every run in ms; the verdict compares the medians of three:

  | Mode | | rep 1 | rep 2 | rep 3 | median | Δ (bound) | verdict |
  |---|---|---|---|---|---|---|---|
  | M0 | baseline p50 | 530 | 535 | 530 | 530 | | |
  | M0 | load p50 | 524 | 527 | 535 | 527 | −3 (≤ +25) | PASS |
  | M0 | baseline p95 | 671 | 668 | 670 | 670 | | |
  | M0 | load p95 | 658 | 671 | 669 | 669 | −1 (≤ +50) | PASS |
  | M1_SHIPPED | baseline p50 | 595 | 589 | 601 | 595 | | |
  | M1_SHIPPED | load p50 | 589 | 607 | 608 | 607 | +12 (≤ +25) | PASS |
  | M1_SHIPPED | baseline p95 | 795 | 809 | 811 | 809 | | |
  | M1_SHIPPED | load p95 | 775 | 818 | 792 | 792 | −17 (≤ +50) | PASS |

  Absolute targets: worst p50 535 / 608 ms (≤ 1.5 s), worst p95 671 / 818 ms (≤ 2.5 s), worst max 687 / 911 ms
  (< 3 s), all PASS. The isolation result (the Δ) and the absolute reply speed are separate verdicts. The absolute one
  is reached with the harness's fake providers, so it says nothing about real provider latency.

  Two earlier full runs, with the generator before its fixes below, also passed D-06.7: local-r1 M0 Δ 0 / +1,
  M1_SHIPPED Δ −2 / −5; local-r2 M0 Δ +5 / +2, M1_SHIPPED Δ 0 / −31.
- **The load in the final run (each L run, about two minutes):**
  - Requests: 3 801 / 3 769 / 3 763, of which `BUSY` 3 720 / 3 679 / 3 649.
  - Pending sets: max 32 in every run. Workers busy at their bound in 95 – 97 % of samples. Replay sessions: 10 of 10.
  - Files made: 53 / 58 / 41 (mixing wall time 368 – 578 s per run across four lanes). Erased: 46 / 54 / 43.
  - Streamed: 111 / 128 / 122 MB in 89 / 114 / 84 reads and Range parts, every one answered 200 / 206.
  - 429: 0. The natural listener: 20 / 20 / 19 resumes, 0 refusals.
  - CPU mean ≈ 87 % (max 98 – 99 %) against ≈ 10 – 11 % in the baselines. Load process RSS 232 – 247 MiB; its event
    loop's delay p99 21 – 23 ms.
  - No fallback: 32 sets pending when the pool was killed; 15 s later 0 Replay sessions and 0 jobs changed.
- **What the load cost the call path (reported, not hidden).** The call path's database commands (commit, Safety,
  begin, activate, end) rose in p95 from 23 – 27 ms in the baselines to 41 – 49 ms under load, with max 91 – 136 ms
  against 47 – 73 ms. Single statements did not move (p95 9 – 24 ms against 13 – 18 ms). No live session waited on a
  Replay lock. The only live lock waits were live-to-live advisory waits (`begin_call`,
  `acquire_background_permit`). The cause is CPU scheduling on one shared machine. First Audio did not move beyond the
  margin.
- **What the storm cost the Replay service itself (reported; no contract bound applies; cause not isolated).**
  - **What was seen.** Under a `BUSY` storm of about 30 requests a second, every route answered slowly, cheap status
    polls included: first byte p50 0.6 – 0.9 s, p95 1.7 – 2.0 s, max 2.0 – 4.4 s. The natural listener's resume first
    byte was p50 545 – 762 ms, max 1 060 ms. In the earlier runs it was p50 ≈ 22 ms; there, a person's two loops
    shared one set, and the storm was about half as large.
  - **What was ruled out, by a diagnostic trial** (one repetition, the same code, a sampler of the Replay role's
    sessions every 100 ms, ≈ 8 700 session samples):
    - the admission lock: 2 samples waited on it;
    - the database pool: all five service connections were busy at once in 7 % of samples, and the sessions were
      mostly idle;
    - the load process's event loop: its delay p99 was ≤ 23 ms.
  - **Where it sits, then:** outside PostgreSQL, in the one load process that hosts both services, the auth gateway,
    76 client loops and the workers' orchestration, on a machine at 87 – 99 % CPU. It was not isolated further.
  - The contract sets no bound for a Replay read's first byte. A resume at a 10-minute cap is no audible stop while
    the player's buffer leads, which is the phone's part (step 5). A phone does not retry `BUSY` itself. The service's
    own latency under its pool's own CPUs belongs to V-24b.
- **Found by V-24a and fixed (forward, before any merge or hosted apply):** `0196`'s admission let two requests that
  each counted 31 pending sets both add one (33 observed against the bound of 32).
  `server_request_transient_media_v1` now takes one transaction advisory lock
  (`qandeel.transient-admission.v1`) before it counts. A new verify-0196 scenario, V31u, proves it: one person's 16
  parallel requests leave 2 active sets; 16 people against 31 pending sets admit exactly one. The scenario fails on the
  old `0196`. C1c is narrowed, declared: exactly this one advisory key, and no other advisory or table lock.
- **The proof's own faults, found and fixed before the final run (no criterion changed):**
  - BUSY was never reached at first, so the phones were raised to 38 (76 loops for 32 places).
  - A Range cut was counted as status 0, so no resume was recorded; the client now keeps the response status.
  - The natural listener now starts first, so its 60-minute file is made before the queue fills.
  - A connecting session (state `NULL`, no name yet) was taken for an unnamed Replay session; it is counted apart.
  - The harness's own teardown, which deletes its people's rows from every table with a `user_id`, was taken for a
    foreign transient session. Now only a call of a transient definer counts.
  - A person's two loops asked for the same subject, so they shared one set (`0196` (b)), and one loop's release cut
    the other's read with 404. That is the contract working; no phone plays one recording in two players. Each loop
    now has a subject of its own, and refused reads are counted per route and asserted to be none.
- **The harness, additive and report-only (declared):** a mode filter (`S8B05_CP3_MODES`), skipping its reliability
  blocks when filtered; the raw First Audio samples; a timer around the call path's SQL. Nothing it measures or
  decides changed, which `tests/s8b-07-cp1b-first-audio-isolation-contract.test.mjs` pins.
- **CI:** the contract test, and the proof once in the rclone step (`REPLAY_PROOF_STORE=s3`). There it adds the store
  upload probe: the call writer's own `S3PrivateAudioObjectStore`, putting to the same store under the load.
- **Not proven here:** V-24b (on the hosted pools), V-35b and the hosted alert policies stay pre-deployment conditions
  (HOSTED-DEPLOY-01). The CI run (4 vCPU, rclone S3) has not happened yet.

**Step 5, the phone (Sheet A: call listening; Sheet B: the original audio of a V2 Replay):**
- **The engine (`transient-playback.ts`, one per subject `call:<callId>` / `replay:<versionId>`).** Contract §15, §19.2,
  §20 on the phone:
  - streaming only, through the existing Voice Note player port (`createAudioPlayer({ uri, headers })`, never
    `downloadFirst`); no file, no storage, no cache; the played position lives in memory only;
  - the stop rules of §15.2: the local deadline, the status check every 10 s while playing, a player error, the
    owner's own deletion first;
  - the Range resume of §19.2: the exact position read from the player, the status first, at most 3 resumes a minute
    (backoff 0 / 1 / 2 s); a drop and the 10-minute response cap resume without a lost or a repeated span;
  - the renewal before the end (§20 rule 1, lead L = 5 min within 3 – 10 min) and the hand-over (rules 2 and 3: a
    muted standby, the 20 – 40 ms ramp, a released file never reused);
  - one playback slot for the phone (`playback-owner.ts`): a Voice Note, a call recording and a Replay take it from
    each other; **a live call refuses a transient play and evicts the one playing**, releasing its player and its set.
- **Sheet A, the finished call's record** (`CallRecordListening`, through a companion seam of the S8B-06 record, whose
  J7 mark is unchanged):
  - A0 PREPARING: CL-10, and the play not available;
  - A1 – A6: CL-01 / 02 / 03, CL-04 after 1 s without audio, CL-05 when it cannot be played now (`NONE`, `BUSY`,
    `LIVE_CALL_ACTIVE`);
  - A11: CL-08 and CL-09 under the time;
  - A7 / A8: CL-06 / CL-07 only for the cause the server proves, otherwise CL-11, in this session only.
- **Sheet B, the Replay player.** The S7-04 player takes a neutral clock port (`replay-player/moment-clock.ts`; the
  player names no audio). Its implementation is `original-audio/replay-audio-clock.ts`, injected by the integration
  runtime only for a V2 version with an audio moment; V1 has no clock and is unchanged.
  - The B2A time authorities:
    - the Spine and the position change only at a window's start or a text item's start (V-23, C-B2, D-05.5);
    - the moment line moves only within its window (B2S);
    - a Spine tap starts the target window from its start (B2T);
    - a TEXT moment stops the audio, shows no line and keeps the V1 pace (B2X, V-29);
    - pause freezes both.
  - One window per turn (C-B1): a turn's later units present its one window. The boundary pause is the phone's (§5.4):
    the real elapsed time when proven and not shortened, otherwise 1.5 s.
  - The frames and notices:
    - RA-04 / RA-05 above the next moment;
    - RA-06 … RA-08 under the window (NOT_SPEAKING is silent);
    - RA-15 announced at a MIX's start (accessibility only);
    - RA-11 after 1 s, RA-12 with the existing «Try again»;
    - RA-01 / RA-02 in place of the V1 pacing line, for V2 only.
  - An audio moment's text is shown under RA-03 as DERIVED, never as the original message.
  - B13: once it can no longer play, RA-09 / RA-10 only for a proven cause, otherwise RA-17, and **the reading is
    withheld: no fallback** to text or to the reading pace.
  - B1a – B1c: the S7-02 selection is unchanged (a turn is one message with one mark). A voice turn of several units
    carries RA-16 as its mark's hint, and RA-13 under it where the server gives its length.
- **The mobile V2 acceptance (declared re-anchor below):**
  - the adapter honours exactly V1 and V2, V2 the mirror of the API's tuple value for value;
  - an ORIGINAL_AUDIO moment is renderable only under V2, MIXED never;
  - the same analysis draws the same disclosure whatever the medium: the medium changes what is heard, never what is
    drawn.
- **Configuration:** the Replay Media Service's origin, `qandeelReplayMediaBaseUrl` (optional, no secret). When it is
  absent, the approved `NONE` mapping applies (CL-05 / RA-12) and nothing is fetched. The native manifest's
  configuration keys add it.
- **D-05.7 (b):** no UI sound ships.

**Copy Gate R1.1, as shipped.** These are the 28 rows the Product Owner APPROVED on 2026-11-07, with CL-11 without its
final full stop. `original-audio-copy.ts` carries exactly these; `tests/s8b-07-cp1b-mobile-playback-contract.test.mjs`
pins them.

| Row | Arabic | English | Status |
|---|---|---|---|
| CL-01 | تشغيل تسجيل المكالمة | Play call recording | APPROVED |
| CL-02 | إيقاف تسجيل المكالمة مؤقتًا | Pause call recording | APPROVED |
| CL-03 | تسجيل المكالمة | Call recording | APPROVED |
| CL-04 | جارٍ تحضير التشغيل… | Getting playback ready… | APPROVED |
| CL-05 | تعذّر تشغيل تسجيل المكالمة الآن | The call recording can't be played right now | APPROVED |
| CL-06 | انتهت مدة الاحتفاظ بتسجيل المكالمة | The call recording's retention period has ended | APPROVED |
| CL-07 | حُذف تسجيل المكالمة | The call recording was deleted | APPROVED |
| CL-08 | يُحتفظ بالتسجيل حتى {date} كحدٍّ أقصى | The recording is kept until {date} at the latest | APPROVED |
| CL-09 | إعادة عرض من هذه المكالمة | Replay from this call | APPROVED |
| CL-10 | جارٍ تجهيز التسجيل | The recording is being prepared | APPROVED |
| CL-11 | تسجيل هذه المكالمة غير متاح | This call's recording isn't available | APPROVED |
| RA-01 | يُسمع الصوت داخل المقاطع المختارة بتوقيته الأصلي، وقد تُختصر الفواصل بينها مع الإشارة إلى ذلك. | Audio in the selected passages keeps its original timing; pauses between them may be shortened, and are marked when they are. | APPROVED |
| RA-02 | يُسمع الصوت داخل المقاطع المختارة بتوقيته الأصلي، وقد تُختصر الفواصل بينها مع الإشارة إلى ذلك. وتُعرض الرسائل المكتوبة بإيقاع مناسب للقراءة. | Audio in the selected passages keeps its original timing; pauses between them may be shortened, and are marked when they are. Written messages are shown at a reading pace. | APPROVED |
| RA-03 | نص مستخرج آليًا من الصوت، وليس الصوت الأصلي | Text transcribed from the audio, not the original audio | APPROVED |
| RA-04 | مضى هنا {d} في التسجيل، واختُصر هذا الفاصل عند الاستماع. | {d} passed here in the recording; this interval is shortened for listening. | APPROVED |
| RA-05 | من تسجيل آخر. | From another recording. | APPROVED |
| RA-06 | انقطع الاتصال هنا {d}. | The connection dropped here for {d}. | APPROVED |
| RA-07 | كان الميكروفون مكتومًا هنا {d}. | The microphone was muted here for {d}. | APPROVED |
| RA-08 | فُقد هنا جزء من التسجيل مدته {d}. | A {d} part of the recording was lost here. | APPROVED |
| RA-09 | انتهت مدة الاحتفاظ بالتسجيل الأصلي، فلم يعد تشغيل إعادة العرض هذه ممكنًا. | The original recording's retention period has ended, so this Replay can no longer play. | APPROVED |
| RA-10 | حُذف التسجيل الأصلي، فلم يعد تشغيل إعادة العرض هذه ممكنًا. | The original recording was deleted, so this Replay can no longer play. | APPROVED |
| RA-11 | يُجهَّز الصوت… | Preparing the audio… | APPROVED |
| RA-12 | تعذّر تشغيل الصوت الآن. | The audio can't be played right now. | APPROVED |
| RA-13 | مقطع صوتي كامل · {d} | A whole voice passage · {d} | APPROVED |
| RA-14 | صوت هذه اللحظة | This moment's audio | APPROVED |
| RA-15 | يُسمع صوتان معًا هنا. | Two voices are heard together here. | APPROVED |
| RA-16 | يُختار هذا المقطع الصوتي كاملًا | This voice passage is selected as a whole | APPROVED |
| RA-17 | لم يعد تشغيل إعادة العرض هذه ممكنًا. | This Replay can no longer play. | APPROVED |

**RA-08's floor: a limited Copy Gate amendment (Product Owner, 2026-11-08).** The row's words above are unchanged. The
amendment only decides when RA-08 is shown:
- A writer loss greater than 0 and under 1 000 ms has no RA-08 line and no announcement. "0:00" is never shown.
- A loss of 1 000 ms or more keeps RA-08 with its approved text.
- What it does not change:
  - the loss itself, the recording's timing and the presentation map (the span stays whole in the plan);
  - measurements and diagnostics;
  - playback errors, a loss of content during renewal, and the HC limits;
  - RA-06, RA-07 and every other row.
- It only hides an unneeded line on the screen. The lost content is not treated as present, and the recording's history
  is unchanged.
- Code: `WRITER_LOSS_LINE_MIN_MS` in `ReplayAudioViews.tsx`. Tests at 1, 999 and 1 000 ms, in both languages, with RA-06
  and RA-07 unchanged at 999 ms (`replay-audio-clock`, `replay-audio-views`); with the floor at 0, 4 of them fail.

**Step 5, verification (functional, on jest's fake clock; not the device's):**
- `original-audio`, 104 tests:
  - the engine (29): Play / Pause / Seek / Resume; Range resume after a drop and after the 10-minute cap; no
    duplicated or lost audio; renewal near the end; no CL-11 while the source is available; the live call's priority;
    no persistent leak; the delayed-Range latency simulation;
  - the client (19);
  - the Replay clock in the S7-04 controller (14);
  - the Replay surface rendered in Arabic and English (14);
  - the call record rendered in Arabic and English, with the state → copy mapping (18);
  - the V2 contract in the adapter (4);
  - the voice-turn selection in the real Conversation surface (6).
- The S7-02 / S7-03 / S7-04 / S7-05 and S8B-03 Voice Note suites are green and unchanged in what they assert.
- The full mobile jest: 272 / 274 suites, 3 447 / 3 453 tests. The 6 failures (`depth.test.tsx`,
  `w2-account-access.test.tsx`) fail the same way at the step-4 head on this machine: the surface renders the Arabic
  copy where the tests expect English. Step 5 does not cause them, and CI decides them.
- Not run locally: the iOS Simulator and an Android emulator (this machine is Windows). The native runs belong to
  Mobile CI and step 6.

**Step 5, declared re-anchors (each stated in the PR body):**
1. `tests/s7-04-…`, the FROZEN hash of `projection-adapter.ts`: `3a3ea025…` → `a6610f18…` (the V2 acceptance above).
2. `tests/s7-04-…`, `generationViolations`: the player's creation may add exactly
   `momentClock: replayAudio.clockSource,` (the clock port), and nothing else.
3. `tests/s7-04-…`, `navigationViolations`: `<ReplayPlayer …>` may add exactly `surface={replayAudioSurface}`.
4. `tests/s7-01-…`, `mobileViolations`: `original-audio/transient-media-api.ts` is the one client of the Replay Media
   Service's playback route, and only of it (one `/replay/` route, the playback set, no other Replay path).
5. `scripts/phase-m/native-artifact-manifest.mjs`: the fourth build-time configuration key, optional.
6. `conversation/ConversationSurface.tsx`: a selection mark may carry the composition's own `hint` and one `beneath`
   line. They are wordless in the Conversation layer; the S7-02 seams and rules are unchanged.

**Step 5, deviations and limits (declared, none material):**
- At the local deadline the phone sorts the cause with a new-command POST (the same `0196` predicates). A set still
  PENDING has no artifact to DELETE, so it is left to the server's own expiry.
- Announcements (RA-15, gaps) follow the engine's 1 s tick, so a MIX shorter than 1 s may go unannounced. This is
  checked on the device.
- RA-13 needs a length. The history gives a Voice Note's duration but no per-turn length for a call's turns, so a call
  turn carries RA-16 only.
- `play()` on the last moment starts from the first (the S7-04 rule, unchanged).
- Whether the platform player writes a cache file while streaming is checked on the device (step 6).

**Step 6, CA-07B-2 — the generation hand-over on one player (CONTROLLED AMENDMENT, Product Owner, 2026-11-08):**

A limited controlled change of WP0 contract §20 phone rules 2 and 3 (§20.2, §20.3) and of the approval sheet's §2.7
criteria HC-1 (b), HC-2 and HC-5, as they apply at a generation switch. The R5.1 texts stay in the WP0 package
verbatim, each marked superseded by this amendment. The failed results below stay recorded; none was removed.

- **The original decision (R5.1, APPROVED 2026-11-07).**
  - §20.2: a muted standby player for `G + 1`, aligned to −10 ms ≤ o ≤ 0 in at most 3 re-seeks, then a 20 – 40 ms
    complementary volume ramp.
  - HC-1 (b): content lost 0 (≤ 1 ms), repeated ≤ 10 ms.
  - HC-2: no ≥ 3 ms dip of more than 6 dB, and the 10 ms level within ± 3 dB, in ± 500 ms of the transition.
  - HC-5: every transition passes, and zero `TRANSIENT_HANDOVER_DEGRADED`.
- **What HONOR showed** (step 6, HONOR ALI-NX1, Android 15, the phone's own output captured with scrcpy
  `--audio-dup`, the shipped code at `6c9fa895`): 12 transitions, **none passed**.
  - The pilot repeated 114.7 ms; the other 11 took the degraded path, with a silence of 280 – 455 ms.
  - The **"muted" standby was audible** for 80 – 200 ms after each start or seek. A leak test found a second copy of
    the content (correlation ≈ 1.0; control ≈ 0.05).
  - The alignment could not reach the 10 ms window: the warm-seek jitter of ± 20 – 40 ms is wider than the window,
    and the player's reported place is not the audible one right after a seek.
- **Decision 1 (2026-11-08): a short pause is accepted.**
  - The pause is at most 1 000 ms on the phone's actual output, with one player.
  - No crossfade, no ramp, no muted standby.
  - **Why:** the seamless path cannot be built reliably on the platform player. A short pause at most once per 58 min
    of listening is acceptable, and it removes the second player and its leak.
- **Spike A (10 transitions, one player):**
  - The silence was 580 – 665 ms; nothing was lost; nothing was heard together.
  - But **17 – 70 ms was repeated**: the old player's reported place at the pause and the new player's start each
    vary by ≈ 37 ms, so no fixed allowance fits the 10 ms window.
  - Reading the place after the player confirmed it had stopped returned the same value.
- **Decision 2 (2026-11-08): a repeat of at most 100 ms, at the switch only.**
  - No content may be lost (the approved ≤ 1 ms measurement tolerance; never skipped speech).
  - The two generations are never heard together, and no unexplained audio.
  - No new native player and no second player while these criteria are met.

**The amended texts:**
- **§20.2, the normal path (replaces R5.1 §20.2 1 – 4).** When `G + 1` is `READY` while playing, and the held file
  would stop being readable before its run ends:
  1. the subject's one player is paused;
  2. its place is read once it reports it has stopped (at most 300 ms);
  3. it is released, and its set let go (`DELETE`: `RELEASED`, erasure due at once);
  4. a new player starts the `G + 1` file at that place.

  The place does not move while it is silent, and CL-04 / RA-11 shows if the silence passes 1 s. A pause during the
  switch keeps the saved place, and the resume starts the new file there. A live call releases the player and both sets.
  There is **one player at all times**: §7's standby exception is removed.
- **§20.3, the degraded path (replaces R5.1 §20.3).** It applies when `G + 1` is not `READY` before the held file
  stops being readable, or when `G + 1` is `FAILED`. It is the same sequence as R5.1: pause → place → release → new
  player → seek → play, with CL-04 / RA-11 after 1 s, CL-05 / RA-12 on a failed renewal, and the content-free event.
  The trigger "the standby cannot align" no longer exists. It is still **not** the accepted path.
- **HC-1 (a):** unchanged.
- **HC-1 (b′), at a switch:**
  - content lost **0 (≤ 1 ms)** (unchanged);
  - content repeated **≤ 100 ms** (was 10 ms). *Superseded by Decision 3 below: ≤ 150 ms, final.*

  It is measured on the content clock: `(new content's first sample) − (old content's last sample)`, which is the
  HC-1 lag step plus the silence. Everywhere else (a Range resume, a seek) HC-1 is unchanged.
- **HC-2′, at a switch:**
  - the silence between the −6 dB edges is **≤ 1 000 ms**;
  - outside it (the second before and the second after) HC-2 is unchanged;
  - no second copy of the content in the silence or in ± 500 ms of it;
  - **no unexplained audio** in the silence. One 1 ms block at an edge is the measurement's resolution, so the
    allowance is ≤ 2 ms.
- **HC-3:** unchanged (≤ the calibration + 3 dB, around the switch including its edges).
- **HC-4:** unchanged. It now also requires the switch measurement's own controls (16; below), and a new calibration
  whenever the capture or processing chain changes.
- **HC-5:**
  - ≥ 20 transitions and the one real ≈ 61-minute session, unchanged.
  - Every transition passes HC-1 (b′), HC-2′ and HC-3.
  - Zero degraded transitions, proven per transition: the old generation is `RELEASED`, never `EXPIRED`.
- **Unchanged:**
  - the 30-day retention;
  - the 58-minute file cap;
  - ≤ 2 live generations and the one write path;
  - the bit-exact `pcm_digest`;
  - the stop rules;
  - no audio on the device;
  - privacy, deletion, credits and pricing.

**The measurement (`proof/switch-measure.mjs`, outside the repository).** Per switch, against the generation's own
decoded file:
- the offset before and after;
- the content edges (1 ms blocks, 0.25 ms hops, a fade still counted as heard);
- the −6 dB level edges;
- the recording's own silence in the gap (never counted as a pause or as loss);
- a search for a second copy at any lag within ± 1.5 s (|corr| ≥ 0.8);
- HC-2 / HC-3 in the second either side.

**Its controls** (`switch-controls.mjs`, on a real switch-free capture): **16 / 16 pass**:
- pauses of 300, 999, 1 001 and 1 500 ms;
- 2, 5 and 6.5 ms lost;
- 20 ms repeated;
- 600 ms of natural silence with no switch, and a switch inside it;
- a second copy at −6 and −12 dB, before and after;
- a constant 6.5 ms shift (no switch);
- a clean capture (nothing).

**The capture level.** The phone's media volume was lowered to 4 / 16 for the household's sake, and stays fixed
there for every measurement. The volume changes the loudspeaker only, not the captured signal: the gain to the
reference was 1.364 against 1.366 – 1.368 at 16 / 16. HC-4 was re-run at 4 / 16: 133 windows, zero detections, HF
excess 4.31 dB, so **the HC-3 limit is now 7.31 dB** (stricter than the earlier 7.52).

**Contract tests changed (none loosened):**
- In jest, the standby, alignment and ramp cases are replaced. (8) now asserts:
  - one player alive;
  - no overlap and no loss;
  - the old player paused, then released;
  - the silence > 0 and ≤ `maxSilenceMs`.
- New cases:
  - the place holding through the silence;
  - CL-04 for a switch slower than 1 s;
  - a pause or a live call during the switch;
  - the Replay clock keeping its moment through the switch (§8 of the decision: no event runs ahead).
- The voice-note player port loses the step-5 `muted` option and `setVolume`; the S8B-03 behaviour is unchanged.
- EO V-35 (8)'s standby text is superseded by this amendment.

**F-3 (the degraded event).**
- The content-free `TRANSIENT_HANDOVER_DEGRADED` remains, for the degraded path only. It has no receiver: the app has
  no telemetry channel, and none is added.
- In CP1-B it is a test seam. HC-5's "zero degraded" is proven per transition from the server's own lifecycle: the old
  generation `RELEASED` (switched), not `EXPIRED`.
- A silence over 1 s is shown to the reader as CL-04. It is measured on HONOR, never collected from devices.
- **No mandatory monitoring requirement remains open in CP1-B.** Hosted monitoring stays HOSTED-DEPLOY-01's.

**F-1 (a mixed V2 Replay could not be read).**
- **The cause:** 0183 R-1 gives an original-audio moment no text, while the S7-04 rule "the text of every moment, or
  of none" refused every version that mixed text and audio, both in the API (`replay.service.ts`) and on the phone
  (`replay-history-api.ts`).
- **The fix:**
  - the one viewing answer now covers the moments that are not original audio;
  - an original-audio moment must carry no text, or the version is refused whole;
  - MIXED is unchanged, and a V1 version reads exactly as before.
- **F-2 is not touched:** no text is shown for an audio moment. VA-8 R-1 is not widened, and there is no new ASR
  path. The Product Owner's decision is pending.

**Step 6, after CA-07B-2 — two proven defects fixed within the amendment (2026-11-08):**

The HONOR measurements are in `E:\QANDEEL_REPORTS\S8B-07\CP1-B\step6\captures` (outside the repository, content-free). The volume stayed at 4 / 16 throughout. Neither fix changes a threshold, adds a player or touches the server.

1. **A resume or a seek of the same player (r3 → r4, `c4054cb2`).**
   - **What was seen (batch 3, 8 switches each preceded by a pause and a resume):** once a player had been paused and played again, or seeked, its reported place ran two AAC frames (42.67 ms) ahead of what was heard. The next switch then lost 4 – 26 ms (7 / 8).
   - **The fix:** a player that has played is never started again, nor seeked. A resume or a seek releases it and creates a new one at the place (create, seek, play), the only start proven on the phone. A player prepared at a Replay boundary that has not played yet still starts in place.
2. **One AAC frame at a switch and at a resume (r4 → r5, `620006ef`).**
   - **What was seen (r4: batch 4, 21 switches mixing none / pause-resume / seek; the H10 session, 14 switches):** the content gap at a switch always fell on one of four values one AAC frame apart: +4.3 / −17 / −38 / −60 ms. +4.3 is 4 ms lost (7 / 35). It followed a player made by a resume or by a switch alike. A user resume showed the same pattern.
   - **The fix:** the new file at a switch, and a resume of the paused run at its own place, start `resumeBehindMs` = 21 ms (one frame) behind the place: −17 / −38 / −60 / −81, nothing lost, at most 81 ms heard twice (≤ 100).
   - **The reader's place does not move back.** Each player holds a floor at the place it continues from, so the place shown, the Replay clock and the next read never go below it (§8 of the decision).
   - **Unchanged and exact:** a seek, a first start, a moment's start and the Range resume (§19.2).
   - **§20.2′ step 4 reads accordingly:** "a new player starts the `G + 1` file one AAC frame (21 ms) before that place; the place shown holds".
3. **An open question for the Product Owner: HC-2 at the edge of the pause (not waived).**
   - In the second before a switch, the 10 ms level deviation exceeds 3 dB in some switches (up to 3.70 dB, in every batch, both builds).
   - `proof/level-diag.mjs` places the peak always in the last 10 ms window, the one ending at the −6 dB edge, inside the system's own ≈ 10 ms fade at the pause. Without that window the deviation is ≤ 0.05 dB (batch 2: 11 / 11).
   - As written (the silence is between the −6 dB edges, HC-2 holds outside it), those windows fail. Counting the system fade as part of the pause is the Product Owner's decision.
   - **Correction:** Spike A's report said "within ± 3.01 dB". That was wrong; spike 2 shows 3.16 dB. The report now carries the correction, and the original line is kept.
   - **Answered** by Decision 4 below.

**Step 6, CA-07B-2 Decisions 3 and 4 (Product Owner, FINAL, 2026-11-08):**

Both decisions narrow how CA-07B-2 is read at a switch. Nothing above is removed: the 100 ms text, the 21 ms allowance
and every failed result stay recorded.

- **Why Decision 2 (≤ 100 ms) could not hold (r5, `620006ef`):**
  - The place a stopped player reports differs from what was heard by an amount that changes from player to player
    (−4 … 89 ms). The new player's start also varies by ≈ 40 ms (AAC frames).
  - Taken with no allowance, the content gap at a switch spanned **−81.4 … +45.9 ms (127 ms)** over 112 switches. No
    fixed allowance fits that span in a 100 ms window with nothing lost.
  - On r5 (21 ms behind): batch 5 passed 21 / 21. The H10 session, with a resume before each switch, repeated
    102.1 and 102.4 ms. Batch 6 (22 switches, each after a resume) lost 4.2 – 24.9 ms in 5.
- **Decision 3: content repeated at a switch ≤ 150 ms, final.**
  - Loss stays 0 (≤ 1 ms). The pause stays ≤ 1 000 ms. Nothing may be heard twice at once, and no unexplained audio.
  - The 150 ms is not widened again without the Product Owner. If the final measurement fails, the work stops and
    reports.
  - The Product Owner allowed the new player to start about two frames (≈ 43 ms) behind.
  - Batch 6's own data shows 43 ms would still leave one observed switch losing ≈ 2.9 ms. **57 ms**, inside the
    approved 150, puts every observed gap at −138 … −11 ms: nothing lost, at most 150 ms heard twice.
  - **r6 (`cc194161`): `resumeBehindMs` = 57, `maxRepeatMs` = 150.** It is not counted as a pass until it is proven on
    HONOR on the final build, after a pause and a resume, and after a seek.
  - §20.2′ step 4 reads: "a new player starts the `G + 1` file `resumeBehindMs` (57 ms) before that place; the place
    shown holds". A user resume of the paused run starts the same way. A seek, a first start, a moment's start and the
    Range resume stay exact.
- **Decision 4: HC-2 at the edge of the pause (a limited reading of HC-2, not a waiver).**
  - The phone's own fade when the old player stops is part of the transition, and its time counts inside the
    1 000 ms. That fade is the last **10 ms before the −6 dB edge**, the window established on HONOR.
  - **Inside that window, a fade and nothing else.**
    - No 10 ms window that reaches into it may be more than 3 dB above the level (a fade only lowers).
    - The 1 ms level may not climb back more than 1.5 dB above its lowest point, walking to the edge (a dip that comes
      back is a defect). On HONOR the rebound is ≤ 0.83 dB over 166 edges.
  - **Outside that window,** the 10 ms level stays within ± 3 dB in the second before.
  - **Unchanged over the whole second, the fade window included:**
    - HC-2a's drop (< 3 ms);
    - HC-3;
    - the loss, the repeat, the second copy and the unexplained audio.
  - **New: HC-3 across the pause itself,** with the same 7.31 dB limit. The controls showed why it is needed: a
    click strong enough to break the content's shape moves the content edge back before it, into the pause, where
    HC-3 was not measured. The switch still failed, as a loss, but under the wrong criterion. On HONOR this measure
    is ≤ 0.3 dB.
  - The second after the pause is read as written. *Superseded by Decision 5 below: the first 10 ms after the start
    are read the same way.*
  - **The earlier results, re-read:** of 166 edges in every capture (r3 – r5), 13 fail HC-2 as written (≤ 3.70 dB),
    and none fails the reading. Outside the window the deviation is ≤ 0.06 dB.
  - The as-written value is still computed and reported beside it, and no earlier report was overwritten.
- **The measurement's own controls** (`switch-controls.mjs`, on the real switch-free capture): **29 / 29 pass**.
  - The 16 earlier controls are unchanged.
  - **2 positive controls**, each with the HONOR fade at the switch (linear over 20 ms, −6 dB 10 ms before the
    stop). The fade alone passes (1.94 dB as written). A steeper monotone fade inside the 10 ms (4.21 dB as written)
    passes too: the reading admits only what it was meant to.
  - **11 negative controls**, each failing under the criterion it targets:

    | Defect | Where | Fails on |
    |---|---|---|
    | a click at the content's peak | inside the window | HC-3 across the pause, and loss |
    | a click at a quarter of the peak | inside the window | HC-3 before |
    | a 4 dB dip that comes back | inside the window | fade rebound (3.29 dB) |
    | a 4 dB rise | inside the window | fade rebound (3.53 dB) |
    | 5 ms of content removed | inside the window | loss, unexplained, HC-3 across the pause |
    | 10 ms of a second copy at −6 dB | inside the window | loss, fade rebound |
    | a 3.5 dB dip of 12 ms ending 11 ms before the edge | beside the window | HC-2 level (3.5 dB) |
    | a 4 dB step 20 – 30 ms before the edge | beside the window | HC-2 level (3.78 dB) |
    | a 4 ms dropout 11 – 15 ms before the edge | beside the window | loss, HC-3 across the pause |
    | a click at the content's peak 15 ms before the edge | beside the window | loss, HC-3 across the pause |
    | a 3.5 dB dip right after the pause | the second after | HC-2 level after |
- **Volume:** fixed at 4 / 16 for every measurement (not changed).
- **Long tests:** 10 / 15-minute sessions and the accelerated clock during development. The ≈ 61-minute session runs
  once, as the final acceptance, after the transitions and the short sessions pass.
- **The contract test** `s8b-07-cp1b-mobile-playback-contract` now pins `maxSilenceMs` 1 000, `maxRepeatMs` 150,
  `resumeBehindMs` 57 (below `maxRepeatMs`) and `stopWaitMs` 300.
- **Unchanged:**
  - HC-1 (a);
  - the loss limit;
  - HC-2 everywhere except that 10 ms window;
  - HC-3 and HC-4;
  - HC-5: ≥ 20 transitions and the one long session, zero degraded (the old generation `RELEASED`, never `EXPIRED`),
    ≤ 2 live generations;
  - the 30-day retention and the 58-minute cap;
  - the bit-exact digest;
  - privacy, deletion, credits and pricing.

**Step 6, CA-07B-2 Decision 5: HC-2 at the start of the new generation (CONTROLLED AMENDMENT, Product Owner,
2026-11-08):**

A limited controlled change of CA-07B-2's HC-2′ and of Decision 4, as they apply at a switch. It changes how the
natural fade is measured. It is **not** a general permission to exceed the audio quality limits.

- **What HONOR showed (r7, `2f620428`; the final batch of 24 transitions, NONE / PAUSE_RESUME / SEEK / NEAR_EXPIRY):**
  - 23 / 24 passed as written.
  - One switch (NEAR_EXPIRY, 4 → 5) read **3.22 dB** for HC-2's level in the second after the pause. Its maximum was
    in the first 10 ms after the new player's start: outside them 0.02 dB, rise 0, rebound 0.49 dB, the pause 558.75 ms,
    nothing lost, 81.17 ms repeated, no second copy.
  - Decision 4 had read only the last 10 ms before the pause. The second after was read as written, so the switch
    failed. It is kept recorded as a failure as written.
- **Decision 5:**
  - The natural fade in the **first 10 ms after the start** is part of the transition. It is read exactly as
    Decision 4 reads the last 10 ms before the stop: a fade only inside the window (no 10 ms window more than 3 dB above
    the level, no rebound above 1.5 dB), and ± 3 dB outside both windows.
  - Both windows count **inside the 1 000 ms**: the transition is the pause plus 2 × 10 ms.
  - The windows never widen on their own: a slower fade, or a defect that starts inside a window and runs past it, fails.
  - The exception never hides a loss, a repeat over 150 ms, two generations heard together, a click or unexplained
    audio.
- **The criteria at a switch, final:**
  - a pause ≤ 1 000 ms, both fade windows counted;
  - repeated ≤ 150 ms;
  - lost 0 (≤ 1 ms);
  - nothing heard together, and no unexplained audio (≤ 2 ms);
  - HC-2 ± 3 dB outside the last 10 ms before and the first 10 ms after;
  - HC-3 ≤ 7.31 dB (4 / 16) either side and across the pause.

  The pause and the repeat limits are not raised, and the exceptions are not widened, without a new Product Owner
  decision.
- **Correction:** Decision 4's line "the second after the pause is read as written" is marked superseded where it
  stands; it is not removed.
- **The measurement's controls: 46 / 46 pass.** These are the 29 above and 17 new ones mirrored on the start side:
  - a defect from S + 5 to S + 40 ms;
  - a slow fade to S + 30 ms, which the window does not absorb;
  - a dropout across the window's edge;
  - a 965 ms gap, which fails since 985 + 20 > 1 000, while 955 ms passes.
- **The r7 batch re-read under Decision 5, without re-recording:** **24 / 24 PASS**, each kind 6 / 6.
  - The pause ≤ 686.5 ms; the transition with both windows ≤ 706.5 ms; repeated ≤ 129.17 ms; lost 0; unexplained
    ≤ 1 ms; no second copy.
  - HC-2 after, outside the start window, ≤ 0.03 dB; the start's rise ≤ 0.01 dB and rebound ≤ 0.49 dB.
  - Every field outside Decision 5's is identical to the original run. The as-written value stays in the report beside
    it, not as a criterion.
- **No re-test for a tool change:** the re-read used the same captures. Later builds re-run the long session only (below).

**Step 6, the remaining work (r8 – r11, 2026-11-08):** each defect below was proven on HONOR, fixed in the narrowest
place with a test that fails without it, and re-proven on the device. None changes a threshold or adds a player.

| | What HONOR showed | The fix | On HONOR after the fix |
|---|---|---|---|
| F-7 (r8, `851e6173`) | A0 → A1: a call row stayed on PREPARING after the recording was sealed; the history was read only at first open, per call turn and after a send | while a shown call row is PREPARING, the newest page is re-read every 5 s, at most 36 times; nothing is written | PREP2 sealed → AVAILABLE on the next read (2.9 s), then played |
| F-8 (r9, `e21e4125`) | a failed source (a 503) left "Getting playback ready" for ever: `expo-audio` on Android reports a source error in `status.error` with the state `idle`, never `error` | the player port reads a non-empty error as a failure | three Range resumes, then CL-05 |
| F-9 (r10, `57748f39`, server only) | a response ended by its 10 min lifetime (V-35) was never reported: with the whole body already in an unread socket, destroying the streams does not settle `pipeline` | a termination settles the response itself | H15, lifetime lowered to 20 s: cut at 20.0 s, the phone's Range `491520-` → 206, played on with one exact offset (1 277 points, no switch) |
| F-1, third place (r11, `feaad0fb`) | the Replay screen still refused a mixed V2 version: `consistent()` asked a text of every moment of a VIEWABLE version | the viewing answer covers the text moments; an audio moment carries no text or the version is refused whole; an audio moment is read by its sound (no RA-03 text, F-2 open) | the mixed Replay opens and plays 1 → 10 of 10, RA-05 and RA-14 shown, no text on an audio moment, a text moment shows its text |

**Contract pins re-anchored in step 6 (each declared beside its pin; nothing loosened):**
- S7-03 and S7-04: `replay.service.ts` (F-1).
- S7-04: `replay-history-api.ts` (F-1) and `projection-adapter.ts` (r11, `hasOwnReading`).
- S8B-04: the player port's release now mutes first (r7, F-5). The stop-and-release order is unchanged.
- **Reviewed at closure (2026-11-08):** each of the four is an exact hash or an exact pattern of the file as it now
  stands, with its reason declared beside it. Every other assertion of those tests is unchanged: the S7-03 / S7-04 guard
  lists, the decoders, the V1 behaviour and the S8B-04 stop-and-release order. None widens what an S7 or S8B contract
  admits. RA-08 changed none of the pinned files (`projection-adapter.ts` keeps `cc4b7a4f…`).

**Local verification at the end of step 6:**
- API jest: 347 suites, 7 821 passed, 1 skipped (r11; no API code changed after it).
- Mobile jest (with RA-08's floor): 3 467 passed, with the same 6 locale-dependent failures as at the step-4 head
  (`w2-account-access`, `depth`).
- Root contracts: 1 782 / 1 782 (forward-safety is run in CI only).
- Task-closure governance: 24 / 24.
- The 0183 / 0185 / 0186 verifiers run against PostgreSQL in CI only (`node --check` locally).

**Step 6 results (HONOR ALI-NX1, Android 15, volume 4 / 16; evidence in `E:\QANDEEL_REPORTS\S8B-07\CP1-B\step6`):**

| Check | Result | Note |
|---|---|---|
| HC-4 calibration | PASS | 133 windows, zero detections; HC-3 limit 7.31 dB |
| HC-1 … HC-3 at ≥ 20 switches (r7, Decision 5) | PASS 24 / 24 | above |
| HC-5, zero degraded and ≤ 2 live, the 24 switches | PASS | 24 / 24 `RELEASED`, zero `EXPIRED`, at most 2 live, every PCM equal to G1's |
| HC-5, the real ≈ 61-minute session (r11) | PASS | H60 from its start in real time, the clock not moved, the default stream timing; one 62:00 capture. G1 was `RELEASED` at the one switch (53:03 of content), 266 s before its real 58:00 expiry. Playback ran on G2 past that expiry to 60:00. Zero `EXPIRED`, at most 2 live, the two files byte-identical. Measured over the whole span (7 chunks, 37 390 points): no step, silence or loss anywhere but the switch, including the Range resume 50:21 into the capture. The switch: pause 644.75 ms (transition 664.75), repeated 59.42 ms, lost 0, no second copy, unexplained 1 ms, HC-2 outside the fade windows ≤ 0.05 dB, HC-3 ≤ 0.89 dB |
| Range resume mid-body (`cut-h60-slow`) | PASS | cut mid-body, Range `1360209-` → 206, one exact offset over 1 127 points |
| Range after the lifetime cap (V-35) | PASS after F-9 | above |
| V-32 deletion while playing (device) | PASS | the owner's DELETE from a second session (200 in 30 ms); the phone's player stopped 4.7 s later (bound ≤ 10 s), after one status round; no generation left live |
| No audio stored on the phone | PASS | Data 1.99 MB, Cache 1.88 MB after > 90 MB streamed; no external folder. The release build allows no `run-as`, so this is the system's own count, not a file listing |
| A corrupt segment | PASS (fail-safe) | both generations `FAILED / DECODE_FAILED`, nothing streamed, one retry, CL-05 |
| A0 → A1 | PASS after F-7 | |
| B1a – B1c (selection, RA-13) | PASS | needed the proof server's temporal service and commit events (harness only, no product code) |
| F-1 on real data | PASS after r11 | |
| Replay V1 regression | PASS | a one-message V1 version: its own pacing line, no audio surface, no request to the pool |
| Voice-note regression, failure path (r11) | PASS | a 503 from the proof server's store (its bytes lost on a restart) → "The message can't be played right now" in ≈ 3 s, the player released |
| Voice-note regression, success path (r12) | PASS | a new 5.8 s note recorded with the microphone, settled by the proof server's deterministic test fake (no provider, no cost; NO_SPEECH, so nothing committed), then played to its end with no failure (`playing=true` 0 → 5 833 ms). The note then loops on Android: `QAN-BL-MOB-04`, older than CP1-B |
| Live call during listening (r12) | PASS | listening played 3.3 s; the call's start paused and released its player 20 ms apart, 2.4 s before the call's `started_at`; nothing played after; the generation ended `RELEASED`; the call ended `USER_ENDED`. The rail took touches below where it was drawn: `QAN-BL-MOB-05`, cause not established |
| TalkBack (r12) | RAN; labels and focus PASS; the spoken RA-15 / RA-16 NOT PROVEN | TalkBack turned on and then off, its settings restored exactly. Under it, the selection's voice passage is one checkbox with its label, and RA-13 is its visible line. adb cannot move TalkBack's focus on HONOR (no root; a tap bypasses it), and the hint (RA-16) and the announcement (RA-15) are spoken only. jest covers both |
| Arabic / RTL (r12) | PASS | the proof app only (`set-app-locales ar`), then restored to `[]`; the system stayed `en-US`. Arabic rows and RTL on the call listening line (its thumb from the right, CL-05 in Arabic), RA-13 «مقطع صوتي كامل · 0:09», the selection and the whole-conversation part |
| iOS | CI PASS; VoiceOver DEFERRED | the iOS Release simulator build and its boot smoke pass in Mobile CI. VoiceOver does not run on the Simulator, so nothing about it is claimed: it is deferred to a real device (`QAN-BL-VOICE-04`'s physical-device list) |

**Observations (step 6):**
- **RA-08 below one second:** implemented as the Product Owner's limited Copy Gate amendment (above, after the 28 rows).
- **O-1:** the phone orders two exchanges whose user turns share one `createdAt` by their random id
  (`compareExchanges`; the API pages `created_at DESC, id DESC`). It predates CP1-B; only the proof fixtures were
  changed. Admitted as `QAN-BL-MOB-03`.
- **F-2:** see the Product Owner's decisions below.
- **F-3:** see the Product Owner's decisions below.
- **Proof-harness limits, not product failures:**
  - the proof server's audio store lives in memory, so a recording made before its restart cannot be served (CL-05,
    fail-safe);
  - a live call recorded in the proof session is not in the pool's store (CL-05, fail-safe);
  - one fixture holds 3 s of audio under a 1:00 record.

**The Product Owner's decisions after step 6 (2026-11-08):**
- **HC-1 … HC-5:** approved, the real session past the 58-minute expiry included.
- **RA-08:** a limited Copy Gate amendment (above). Implemented with its boundary tests.
- **O-1:** recorded in the backlog as its own item (`QAN-BL-MOB-03`), not fixed in CP1-B.
- **F-2, deferred:**
  - The decision stands: no RA-03 text in Replay V2, VA-8 R-1 not widened, no new ASR path and no paid service.
  - The research (`conversation_turns.content` as a possible source of an audio moment's text) stays in
    `E:QANDEEL_REPORTSS8B-07CP1-Bstep6F2_RESEARCH.md`, with the decision deferred.
  - It does not block CP1-B. A new decision of the Product Owner reopens it.
- **F-3:**
  - `TRANSIENT_HANDOVER_DEGRADED` reaches no receiver. The composition passes no `onEvent`, the app has no telemetry
    channel, and the API has no route for a client's events.
  - No approved monitoring path allows a limited change inside CP1-B. A receiver needs a change to the approved route
    contract (§6).
  - So it is recorded as `QAN-BL-PROD-11` under HOSTED-DEPLOY-01. It blocks the deployment, not the merge.
  - It is not described as complete: HC-5 is proven from the server's own lifecycle, not from the event.
- **iOS:** run what the Simulator and CI can prove; VoiceOver deferred to a real device; no new iOS task.
- **No repeat** of the 61-minute test or of the transitions for copy, documentation or accessibility changes: the
  playback engine and its timing did not change after r11 (RA-08 changes a line's visibility only).

**Found in step 6's last checks, outside CP1-B, admitted (BG-06):**
- `QAN-BL-MOB-04` (HIGH): a voice note on Android starts again from its start at its end, while its control shows
  "play". It is S8B-03's end-of-note branch, which CP1-B did not change.
- `QAN-BL-MOB-05` (HIGH): during a live call on HONOR, the call rail takes touches ≈ 400 px below where it is drawn.
  After a call, the screen takes no touch until the app restarts. CP1-B changed no layout of the call surface or the
  switcher. The cause is not established, and `main` was not tried on the phone.

**The Product Owner's order of 2026-11-08: fix API CI and the mobile defects before the merge.**

- **A — the media service proof on Linux CI (`prove-0196-media-service`, 9 / 15 at `644a73b7`: S05, S06 a – g, S07 1 – 3).**
  - The cause is the harness alone. The product (`transient-stream.ts`, the controller, r10's settling) is unchanged.
  - The proof's slow reader paused a socket over TCP loopback. On Linux, loopback autotuning gives MB-scale buffers, so
    the kernel took the whole file (1.48 MB) before the reader read: the server's pipeline finished, and the cut came after
    it, not during it. On Windows the loopback buffer is ≈ 0.4 MB, which is why it passed there. This is §15.3's own
    statement, that bytes already in kernel buffers cannot be recalled, met by a harness that let the kernel hold
    everything.
  - The fix (`29a546f1`): the paced reads cross a Unix socket (a named pipe on Windows), a fixed-capacity link handed to
    the same `http.Server`. Its capacity is measured at the start and must leave the stream still running at the cut. A
    precondition asserts that no cut lands on a response that is already `COMPLETE`.
  - Nothing else changed: every assertion; the 15 scenarios; the 5 s re-check with its 2 s fail-closed budget; the 7 s
    bound; ± 1 s at a known end; destroy, never end; no deletion, retention or privacy change; and the 16 KiB/s reader.
  - Locally, on PostgreSQL 17: 15 / 15, each cut by `RECHECK` or `SOURCE_END` after 344 064 of 1 482 114 bytes, at 3.4 – 4.5 s.
    A known end lands within 2 ms. Writes after termination: 0. The next Range answers 404, or 206 for (f).
  - CI on the final head is in PR #385.
- **MOB-05 — fixed in `0a614db5` and tombstoned.**
  - The cause predates CP1-B (W1A-01's fade, and S8B-06 CP3's crossing to the Analysis when a call connects).
  - A Map read that ended without an answer stayed `NOT_FETCHED`. The composition read that as "still being fetched",
    so the fade never began, and the invisible Analysis took every touch.
  - The trigger on the phone was the proof world's projection fixture (Live Head 10) lagging the real Live Head (11). In
    production any failed read does the same.
  - The fix:
    - a read that ended unanswered is settled, for that exact viewpoint, with no timer;
    - an incoming depth takes no touch, and is hidden from assistive technology, until it is drawn;
    - Back still returns.
  - Three jest tests fail without the fix and pass with it.
  - On the Android emulator (API 36), before and after:
    - before, the defect reproduced exactly;
    - after, the rail acts where it is drawn;
    - a call ended from the rail or from its notification leaves a usable screen;
    - the composer and the switcher work at once, with no restart.
  - HONOR was not re-run.
- **MOB-04 — fixed in `0a614db5` and tombstoned.**
  - At its end, a note is paused before it is moved to its start. Media3 keeps `playWhenReady` past the end.
  - A Media3-modelled jest test fails without the fix.
  - On the emulator, with a 25 s synthetic note:
    - before, the platform's PlayerBase log shows a new AudioTrack `started` at each end;
    - after, nothing starts, Play restarts from 0, and Pause pauses.
- **TalkBack RA-15 / RA-16 (spoken): still NOT PROVEN, and jest PASS is not read as a device PASS.**
  - The emulator proves only that the native tree carries a mark's hint (`uiautomator` reads `hint`).
  - This proof world has no voice turn of several units, so RA-16 has no mark to carry. RA-15 needs a V2 MIX playing
    through the Replay pool.
  - The plan written here (one emulator run with such a fixture) is withdrawn and was not run: the Product Owner's
    decision on the accessibility testing scope (below) puts any further proof out of scope.
- **Evidence** (outside the repository): `E:QANDEEL_REPORTSS8B-07CP1-Bmob05-emu`, `mob05-fix`, `mob04-emu`, `ra-emu`.
  The emulator's host microphone was off, and only synthetic audio was recorded.

**The Product Owner's decision on the accessibility testing scope (2026-11-08, after the order above):**
- Every additional TalkBack and VoiceOver test planned is cancelled, the RA-15 / RA-16 proof included. The Product Owner
  reviewed the official Apple App Store and Google Play policies and found no general requirement that an ordinary app
  pass such tests to be accepted.
- No new TalkBack or VoiceOver proof is run. RA-15 and RA-16 do not block CP1-B's merge or the app's launch.
- The historical results stay as they were: the spoken RA-15 / RA-16 are **NOT PROVEN, not PASS**; iOS VoiceOver was
  never run, so it is NOT PROVEN too. Nothing is claimed about either.
- The code and its regression tests stay: RA-15, RA-16, every accessibility label, hint and announcement, and the
  contracts that pin them. Nothing is weakened or removed.
- These tests are not carried forward as a future task. The screen-reader parts of `QAN-BL-VOICE-04` and
  `QAN-BL-NOTIF-05` (PD-09) are accepted as a stated limit, in the backlog. The rest of both items is unchanged.
- The subject reopens only if a specific official condition for acceptance in the Apple App Store or Google Play
  appears, and its reference text is presented before any work.
- No store listing claims VoiceOver or TalkBack support that has not been proven.

*How it reached `main` (S8B-07 R-5, 2026-11-09):* this decision was committed on the CP1-B branch as `9c0fe867`, after
`1a6dcc21`, and was not pushed before PR #385 merged as `a4b30517`. R-5 carries it unchanged. The decision's date
(2026-11-08) and the historical results stay as written above.

**CI correction (step 6):** 0196 has ten `voice_private` internals since step 3 (`transient_unavailable_reason_v1`).
The 0183, 0185 and 0186 verifiers still counted nine, so `verify-api` failed at `e9a155f7`. The count is now ten in
all three. This corrects their stale count; it does not loosen the census, which still requires the exact number.

**The final matrix (CP1-B, 2026-11-08):**

| Area | PASS | DEFERRED | NOT PROVEN |
|---|---|---|---|
| HC-1 … HC-3 (24 switches, Decision 5) | ✔ | | |
| HC-4 calibration | ✔ | | |
| HC-5 (24 switches; the real ≈ 61-minute session) | ✔ | | |
| Range resume; Range after the lifetime cap | ✔ | | |
| V-32 deletion while playing (device) | ✔ | | |
| No audio stored on the phone; a corrupt segment fails safe | ✔ | | |
| A0 → A1; B1a – B1c (RA-13); F-1 on real data | ✔ | | |
| Regressions: Replay V1; voice note (failure and success); a live call during listening | ✔ | | |
| RA-08's floor (999 / 1 000 ms) | ✔ (jest) | | |
| Arabic / RTL on HONOR | ✔ | | |
| TalkBack: labels, focus, RA-13 | ✔ | | |
| TalkBack: the spoken RA-15 / RA-16 | | | ✔ (jest only; no further proof, out of scope by the PO's decision of 2026-11-08; not a blocker) |
| iOS: Simulator build and boot smoke | ✔ (CI) | | |
| iOS VoiceOver | | | ✔ (never run; no further proof, out of scope by the PO's decision of 2026-11-08; not a blocker) |
| F-2 (RA-03 source) | | ✔ (PO decision) | |
| F-3 receiver and hosted alert | | ✔ (`QAN-BL-PROD-11`, HOSTED-DEPLOY-01) | |
| V-24b, V-35b, hosted alert policies | | ✔ (HOSTED-DEPLOY-01) | |
| `QAN-BL-MOB-04`, `QAN-BL-MOB-05` (older than CP1-B), fixed at the PO's order | ✔ (jest + Android emulator, before / after) | | |
| `prove-0196-media-service` on Linux (the harness fix) | ✔ (local 15 / 15; CI in PR #385) | | |

**Matrix addendum (S8B-07 R-5, 2026-11-09; the matrix above is kept as written):**

| Area | PASS | DEFERRED | NOT PROVEN |
|---|---|---|---|
| The synthetic MP4 of the approved S8B-01 profile played on the HONOR handset and on the iOS Simulator (the CP1-B Execution Order, outside the repository) | | | ✔ (**NOT PROVEN — TRANSFERRED TO CP2-A V-I**) |
| V-24b, V-35b, hosted alert policies | | ✔ (now `QAN-BL-PROD-12`, HOSTED-DEPLOY-01) | |

- **The synthetic MP4 proof.** The CP1-B Execution Order asked for it, and the matrix above has no row for it. It was not
  run in CP1-B, and it was not recorded as deferred before R-5. It is neither PASS nor FAIL. It moves to CP2-A's device
  test V-I (WP0 D-DEV-01, §14), beside the proof that the real renderer's output plays on the real HONOR and on the iOS
  Simulator. It is not run now.
- **V-24b, V-35b and the hosted alert policies.** §12.3 left them to CP1-B's closing change to admit under BG-08, and
  CP1-B named them only in `QAN-BL-PROD-11`'s owner line. R-5 admits them as `QAN-BL-PROD-12` and narrows
  `QAN-BL-PROD-11` to the `TRANSIENT_HANDOVER_DEGRADED` receiver and its alert (§14). The F-3 row above is unchanged.

**Not authorized:**
- any hosted resource or deployment (`0196` is never applied to a hosted database);
- paid AI;
- any gate change;
- CP2-A or CP2-B;
- any Replay work on a Live Voice host, and any fallback to one;
- a merge without the Product Owner's «ادمج».

V-24b, V-35b and the hosted alert policies remain pre-deployment conditions (HOSTED-DEPLOY-01). They need a separate
authorization for resources and cost.

## 14. CP2-A WP0 — Video Rendering & Historical A/V Synchronization (FINAL APPROVED, 2026-11-09)

**Status:** `S8B-07 CP2-A WP0 v0.3.1 — FINAL APPROVED — NOT APPROVED FOR EXECUTION`. This is a contract approval. CP2-A
and CP2-B are not started, and nothing in this section authorizes implementation. Recorded by S8B-07 R-5 (the
post-merge governance reconciliation, documentation only), on the Product Owner's R-5 authorization of 2026-11-09.

**Authority:** the approved contract lives outside the repository and is not copied here:
`E:\QANDEEL_REPORTS\S8B-07\CP2-A\WP0\S8B-07_CP2-A_WP0_v0.3.1_FINAL.md` (sha256
`11ac2e9aeac19b29a476c2fd35c219445dbdc3f56fc60b895692ffca60b25bf4`). Beside it in the same folder: the reconciliation of
v0.1 (R0), the v0.2 draft and the v0.3 text as delivered. That contract binds for CP2-A; this section only states what
it decided.

**The split:**
- **CP2-A** renders the Personal Replay video and synchronizes the historical audio with it. It owns the render state and
  the approved output up to its hand-over.
- **CP2-B** owns export, delivery and distribution (`DOWNLOAD`, `SHARE_EXTERNALLY`, `PUBLISH_TO_PUBLIC_WORLD`) and the
  delivery lifecycle.

**The seven Gate 0 decisions, approved at contract level (Product Owner, 2026-11-09):**
- **D-AUTH-01:** the input is a FINALIZED V2 Replay bound to its I-06C distribution package; `PREVIEW_READY` is refused.
  The two fail-closed seams (`resolve_replay_analytical_distribution_authority_v1` and
  `resolve_replay_distribution_prerequisites_v1`) are substituted only inside a temporary PostgreSQL for synthetic
  tests. Every production path stays fail-closed, and success on a temporary database proves no production readiness.
  The producer is `QAN-BL-PRIV-06`.
- **D-TECH-02:** the pinned CI ffmpeg is checked first, then the encoder options are compared. The encoder is chosen at
  Gate 2, after the Spike; licensing is the Product Owner's decision after their adviser's opinion. No GPL build is
  assumed, and the pinned version is not changed.
- **D-DEV-01:** device proof on the real HONOR and the iOS Simulator. The Android emulator only prepares. The synthetic
  MP4 proof transferred from CP1-B (§13, the matrix addendum) joins V-I.
- **D-CAP-01:** no derived caption without an approved source. Text moments show their source text only; F-2 stays
  deferred, and there is no new ASR path.
- **D-SYNC-01:** every audio and visual mark within 1000 / 30 ms, measured after decoding the MP4 on the presentation
  timeline (AAC priming and edit lists included). The CA-07B-2 tolerances do not apply to video.
- **D-PERF-01:** CP2-A runs V-24a-video locally and prepares the real render load. V-24b with that load on two
  independent environments, V-35b, the pools' physical isolation and the Replay pool's general alerts are
  `QAN-BL-PROD-12` (HOSTED-DEPLOY-01). This reads P-2 (§12.4: V-24b "re-run with video-render load at CP2-A") as: the
  load comes from CP2-A, and the hosted run belongs to HOSTED-DEPLOY-01. The approved P-2 and D-06.7 values are
  unchanged.
- **D-SCOPE-01:** CP2-A is proven on the Personal Replay only, and its interfaces do not rule out Shared later. No CP3, and
  `QAN-BL-NAV-03` is not opened.

**The Product Owner's final approvals (2026-11-09):**
- **R-1:** WP0 v0.3.1 as the final text. APPROVED.
- **R-2:** the SPIKE-03 method (reference, crop, masks, normalization, theme, metric definitions), fixed before any run.
  APPROVED.
- **R-3:** the separate text test SPIKE-03T, with text-block position within 2 px per edge at width 720 and the same
  line count. APPROVED.
- **R-4:** the name `AUTH-SUBJ-01 — Protected-Human Analytical Subject-Authority Producer` for the separate engineering
  task that owns `QAN-BL-PRIV-06`. APPROVED. The name does not authorize the task.

**The order before full implementation:**
1. **Gate 1, the Technical Spike (R-6): mandatory, and not authorized.** It needs its own authorization with its named
   approvals.
2. **Gate 1.5, the Visual Gate (VG-CP2A): mandatory**, after the Spike and before full implementation. No approved video
   board exists. The Spike's static frames are a baseline, not a design, and no motion is added without approval.
3. Gate 2, then the full CP2-A implementation and its device proof.

**Also decided:**
- **Hosting:** Replay hosting stays with HOSTED-DEPLOY-01 (INFRA-07, §12). No hosted resource is created.
- **Duration:** no new maximum Replay duration, and the contract proposes none. Any cap needs an explicit Product Owner
  decision after measurement. Resource limits for a render job are separate from the video's length; exceeding one
  splits the work and does not refuse it.

**Backlog (R-5; BG-06 / BG-08):**
- **Admitted:** `QAN-BL-PRIV-06` (`HIGH`, `DEFERRED — OWNED` by `AUTH-SUBJ-01`) under BG-06's fourth route, the Product
  Owner's explicit designation of 2026-11-09. CP1-A's "not admitted" (§10) and the I-06 closure record's non-admission
  stand as written; this is a new decision, not a rewrite of either.
- **Admitted:** `QAN-BL-PROD-12` (`HIGH`, `DEFERRED — OWNED` by HOSTED-DEPLOY-01), the residue §12.3 named.
- **Narrowed:** `QAN-BL-PROD-11` keeps only the `TRANSIENT_HANDOVER_DEGRADED` receiver and its alert. Its owner, severity
  and status are unchanged.
- **Unchanged:** `QAN-BL-VOICE-01`, `QAN-BL-ACCT-03`, `QAN-BL-NAV-03`. S8B-06 is not reopened.
- **Index after R-5:** 108 items; 54 / 4 / 13 / 37 by status (`DEFERRED — OWNED` / `VALIDATION — OPEN` /
  `OPEN — UNASSIGNED` / `CLOSED — TOMBSTONE`), 63 / 42 / 3 by severity. WP0 Appendix E.3 expected "52 / 4 / 15 / 37": it
  inferred the slot order wrongly, taking the third slot for `DEFERRED — OWNED`. The backlog's order puts it first, so the
  two new items raise the first slot. The approved WP0 text is not edited.

**Not authorized:**
- R-6, the Technical Spike, and any video, Skia or FFmpeg code;
- the CP2-A or CP2-B implementation;
- `AUTH-SUBJ-01` or `HOSTED-DEPLOY-01`;
- any hosted resource, download, install, paid service or gate change;
- a merge without the Product Owner's «ادمج».

## 15. REPLAY-COSMOS-01 RB-2 / S1 — Semantic Commit Instants (DELIVERED, 2026-11-23)

**Slice:** `RB-2 / S1 — DELIVERED / READY FOR PO REVIEW — NOT MERGED`. Draft PR #405 on
`replay/rb2-s1-semantic-commit-instants`, from `main` at `5ce3a70c`. **Merge only on the Product Owner's explicit «ادمج».**
S1 is a slice, not a phase or a task closure. S8B-07 stays open. RB-2's S2 – S5 are **not authorized**. Migration `0201` is
**not hosted**. Every voice gate stays `DISABLED`.

### 15.1 Authority and baseline

- **Baseline.** PR #404 (REPLAY-COSMOS-01 RB-1 + FC-0, with the Product Owner's scoped iOS CI exception) merged into
  `main` as `5ce3a70c` on 2026-11-23. RB-1 is recorded in `QAN-BL-VIS-02`'s progress notes in the backlog.
- **Contract.** The RB-2 Historical Analysis Availability Final Execution Contract v1.1 and its v1.1.1 addendum. They are
  Product Owner review documents kept outside the repository, under `QANDEEL_REPORTS/S8B-07/CP2-A/REPLAY-LOCAL-02/amendment/rb2`.
- **Authorization (Product Owner, 2026-11-23): "RB-2/S1 ONLY".** It approves for S1 only:
  - **D-RB2-1:** the visibility-verified observation is the authority.
  - **D-RB2-5a:** migration `0201` holds the semantic commit ledger and its observation functions.
  - **D-RB2-7a:** a controlled trigger addition on the existing Session semantic clock, preserving its authority.
  - **D-RB2-9:** a restricted ledger, governed deletion and a fail-closed commit, subject to the existing privacy and
    export obligations.
  - **D-RB2-11:** transaction identity and a fold-capable recorder, subject to a full atomicity proof.
- **Not authorized:** S2 – S5, `0202`, Replay transport, mobile wiring, exports, live-call protocol changes, a hosted
  deployment, a paid provider test, a gate opening.
- **D-RB2-10:** M-2, the Snapshot-stamped Capture Echo, is the preferred direction for in-call reveals but needs its own
  design review. M-0 is an interim fallback only. S8B-05 is not reopened.

### 15.2 What S1 delivers

- **Migration `0201_s8b_07_semantic_commit_instants_v1.sql`** ([database README](../../database/README.md), last section):
  - the append-only ledger `session_semantic_commit_instants`: one row per committed transaction that moved a Session's
    semantic clock, with the transaction identity (`xact_id xid8`) unique per Session;
  - the recorder, a `DEFERRABLE INITIALLY DEFERRED` row constraint trigger on `session_semantic_clocks`. It folds every
    firing of one transaction into that transaction's one row and writes nothing for a no-op. It aborts (`55000`) on a
    backward move, or on a fold that does not touch exactly one row;
  - the guard, which makes the ledger enforce its own identity and chain rather than trusting the order of `through`;
  - the observer and the bounded sweeper, `service_role` only. They stamp `observed_at` once, and only on rows written by
    another, committed transaction.
- **Verifier** `database/verify-migration-0201.mjs` (`npm run verify:semantic-commit-instants:integration`) and the static
  contract `database/tests/session-semantic-commit-instants-v1.test.mjs` (`npm run test:semantic-commit-instants-contract`).
  Both are wired into API CI.
- **No API, worker, scheduler, Replay read, transport or mobile code.** Nothing in `apps/api/src` calls the observers yet,
  and the static contract asserts that.

### 15.3 The Product Owner's ten proofs

| Proof | Where |
|---|---|
| 1. Several clock UPDATE events in one transaction | B-01 (the real coordinator: 4 events in one exchange), B-02, B-03 |
| 2. Deferred and IMMEDIATE timing | B-01 (nothing before COMMIT), B-02 (per-statement firings fold) |
| 3. Savepoint and transaction rollback | B-03 |
| 4. Concurrency, serialized Session updates | B-04 (two connections; REPEATABLE READ refuses a stale chain) |
| 5. Exactly one ledger row per committed transaction | B-05, by each committed transaction's own xid |
| 6. No misleading row, no needless abort on a no-op | B-06 |
| 7. Immutable observation, idempotent observers | B-07 (an uncommitted row is never stamped) |
| 8. Permission isolation and account erasure | B-08, and the fixture removal through the erasure |
| 9. Every relevant planted defect fails | D-01 … D-11, each beside its canonical control |
| 10. Regression of semantic commit and durability | B-01 / B-02, and the existing verifiers below |

Transaction identity is proven by L-01 – L-04. Every numeric clock difference the verifier prints is labelled
DIAGNOSTIC. No ordering claim rests on one.

**Planted defects.** Each plant is applied in place inside a rolled-back transaction and must be caught by its proof:

| Defect | Caught by |
|---|---|
| D-01 no fold | fold proof: `SEMANTIC_COMMIT_INSTANT_CHAIN` |
| D-02 fold by `through` order, not identity | new-transaction proof: `SEMANTIC_COMMIT_INSTANT_IMMUTABLE` |
| D-02b the same, guard identity check removed | new-transaction proof: the one-row-per-transaction count |
| D-03 no no-op suppression | no-op proof: the range CHECK |
| D-04 a handler swallows the ledger failure | failure-propagation proof |
| D-05 recorder not deferred | deferred proof: a row before COMMIT |
| D-06a observer stamps its own row | own-observation proof: the guard |
| D-06b the same, guard visibility check removed | own-observation proof: the row count |
| D-07 guard admits a re-observation | immutable-observation proof |
| D-08 guard admits an ungoverned DELETE | governed-delete proof |
| D-09 a client role granted the ledger | isolation proof |
| D-10 guard drops the identity check | identity proof |
| D-11 ledger stops cascading from its Session | erasure proof: the erasure answers `RETRY` |

### 15.4 Verification (local, real PostgreSQL 17)

- `verify-migration-0201`: **41 / 41 PASS**, and PASS again on an immediate rerun against the same database.
- Regression on one database migrated through `0201`, run in sequence: `0065`, `0066`, `0068`, `0070`, `0071`, `0072`,
  `0131`, `0135`, `0150`, `0164`, `0169`, `0183` and `0189` – `0201` **PASS**.
  - `0130` **FAILED locally** on its grace-period assertion, which compares the database clock with Node's clock. It fails
    identically on a baseline database without `0201`, and it passed in an earlier local run. It is a local clock issue,
    not a `0201` effect. Its CI result is the authority.
  - `0135` needs the built API (`npm run build:api`). With it, PASS.
- Re-anchored pins, each declared in the PR body: the post-`0196` migration list in `verify-migration-0194/0195/0196`,
  the S8B-05 live-call contract's migration tail, and the thread-establishment contract's database allowlist.
- **Diagnostics (numeric, local, not proofs):**

```
clock UPDATE events in one exchange transaction: 4
reserve + COMMIT median / p95, ms: without the recorder 1.43 / 2.00; with it 2.07 / 2.66
one-Session observer transaction, median / p95, ms: 1.30 / 1.66
```

- **Not tested:** hosted Supabase, any device, any provider. HONOR FC-0, the COSMOS device proofs and the accepted iOS
  first-tap tests are deliberately not repeated.
- **CI:** the exact-head API CI result is recorded on the PR.

### 15.5 Impact on the semantic commit

- **Cost.** One deferred trigger pass per committing transaction that moved a clock: about +0.6 ms median locally.
- **Fail-closed.** A ledger integrity failure aborts the whole semantic commit (`55000`). This is the intended posture
  (D-RB2-9): a commit never lands without its instant. The abort carries no retryable SQLSTATE, so the PROD-RETRY-01 rule
  is unchanged.
- **Unchanged.** The clock's own authority, the coordinator's result, units, turns and durability.

### 15.6 Residue and remaining dependencies

- **Export (D-RB2-9).** The 0130 Personal export carries no engine internals, so the ledger is not added to it. Nothing
  the export carries today is narrowed. Whether a future export must carry it is a Product Owner decision.
- **Replica-mode cleanups in older verifiers** (`0065`, `0066`, `0068`, `0072` and others) disable triggers and cascades.
  In a shared CI database they leave orphaned ledger rows. These are harmless test residue, and those verifiers are not
  changed.
- **Remaining for RB-2:** S2 (the API observer call and a sweeper worker), `0202` (the availability read), the Replay
  transport, mobile wiring, the M-2 design review, and hosted application with HOSTED-DEPLOY-01. Each needs its own
  authorization.
- **Planning.** The post-Replay gap register on the unmerged branch `docs/post-replay-gap-map-2026-11-23` lists full
  historical availability as open. S1 is only its database foundation, and the register is not duplicated here.
- **Backlog (BG-08).** No item is admitted or closed. `QAN-BL-VIS-02` gets a progress note and stays
  `OPEN — UNASSIGNED`.

## 16. REPLAY-COSMOS-01 RB-2 / S3 — Historical Availability Read (DELIVERED, 2026-11-24)

**Slice:** `RB-2 / S3 — DELIVERED / READY FOR PO REVIEW — NOT MERGED` *(merged through PR #408 as `9fe16a55`,
2026-11-24; recorded by S4, §18)*. Draft PR on
`replay/rb2-s3-historical-availability`, from `main` at `f45400a8`. **Merge only on the Product Owner's explicit «ادمج».**
S3 is a slice, not a phase or a task closure. S8B-07 stays open. Migration `0202` is **not hosted**. Every voice gate stays
`DISABLED`.

### 16.1 Authority and baseline

- **Authorization:** the Product Owner's "RB-2 / M-2 + S3 PRODUCTION IMPLEMENTATION — Direct Historical Binding"
  (2026-11-24): semantic commit → S1 durable record → certified clock mark → S3 historical availability read → Replay
  timing. The Sweeper is retired. Frozen: Option B, T = 1000 ms, the 100 ms Android margin, no certified echo before
  timestamp stability, 10 staggered batches with a fresh snapshot per batch, late slots skipped, no mark on a database
  failure, `observed_at` never a timing authority, write-on-change with post-call compaction, iOS fail-closed, after-call
  analysis `AFTER_END`, `0201` frozen, `0202` for S3 and `0203` for M-2.
- **Baseline:** PR #405 (S1) merged into `main` as `f45400a8`. PR #407 (S2 Alt A) is closed without merge. The M-2 HONOR
  proof is complete: CONDITIONAL GO, Android only.

### 16.2 What S3 delivers

- **`0202`** (database README): `server_read_replay_version_availability_v1` and the certification seam
  `voice_private.replay_call_certified_capture_ms_v1`, which in `0202` certifies nothing.
- **Replay Media Service:** `GET /replay/:replayId/versions/:versionId/availability` (`no-store, private`). It translates a
  certified run clock position into the playback map's file position AT OR AFTER it (`RunTimeline.fileMsAtOrAfter`: the
  end of a shortened HELD span, never earlier) and binds the answer to the version, its revision, its source-window digest,
  the SHA-256 digest of the presentation map and the ledger watermark. A malformed database answer is refused whole.
- **Phone:** a pure decoder (`apps/mobile/src/original-audio/replay-availability.ts`) that refuses the answer whole unless
  it is exact and bound to the version and map the player holds. It fetches nothing; consumption is S4.

### 16.3 The moment coordinate (a correction of the direction-change review)

The review assumed a moment's point key equals its clock key. It does not: `projection_same_sp_event_sequence` is the
clock sequence at the live head when the projection was taken (a freshness token, 0072 / 0102), not a coordinate. A
tighter rule cannot be proven, because a transaction may reserve at a moment's SP before it moves the head. So the
completing row is the first ledger row whose `through_sp` passes the moment's SP — the row that seals it. This is
conservative: an assistant-final moment may wait for the next sealing commit (residue, §16.7).

### 16.4 Declared re-anchors

`tests/s8b-05-live-call-contract.test.mjs` (the migration tail), `database/verify-migration-0194.mjs`, `0195.mjs`,
`0196.mjs` (their migration lists), `tests/s7-04-replay-player-navigation-contract.test.mjs` (the approved later Replay
migrations now name `0202` by its whole file name, beside `0195`), `database/tests/session-semantic-commit-instants-v1.test.mjs` (0202 is exactly
the S3 read and touches nothing of S1) and the `voice_private` function censuses of `database/verify-migration-0183.mjs`,
`0185.mjs` and `0186.mjs` (0202's one internal, the seam, derived from the migration text by `database/replay-rb2-census.mjs`;
found by the first CI run of PR #408). Each carries a `RE-ANCHORED by S8B-07 RB-2 / S3` comment. The second CI run
(`a06617b9`) failed in the S6-06 photo proof (`prove-0162` P04: one of three photo objects not erased in the worker's one
cycle): `verify-migration-0202`'s governed erasures had left their five fixture `voice-call/` keys due in the shared
erasure queue, so 23 older due keys filled the worker's 25-key batch ahead of the photos. `verify-migration-0202` now
records the keys each erasure releases, proves they were queued, and discharges exactly those rows (their objects never
existed), as `verify-migration-0183` / `0195` / `0196` do. No product code, proof or migration changed.

### 16.5 Verification (local, real PostgreSQL 17)

- `verify-migration-0202`: 33 / 33, including the census (36 Replay relations, unchanged) and 8 planted defects, each
  with its canonical control. Historical accuracy, as it applies to the read: a committed moment appears at its certified
  position; an uncommitted or rolled-back one never does; a chain gap fails closed; a deploy boundary claims nothing; a
  revision answers bound to its own id and revision; a position after a run is never pulled into it.
- Static: the 0202 contract 5 / 5; S1 contract 7 / 7; S8B-05 live-call contract 16 / 16.
- API jest (replay-media) and `tsc --noEmit` pass; mobile decoder jest 3 / 3.
- The exact-head CI result is recorded on the Draft PR.

### 16.6 Deliberately not done

The Replay timeline does not consume the answer (S4). No export, MP4 or publishing (S5). No Sweeper, worker or schedule.
`0201` is unchanged. Nothing is hosted, deployed or activated.

### 16.7 Residue

- **MEDIUM:** assistant-final moments wait for the next sealing commit (§16.3).
- **Mobile fetch wiring** needs a declared re-anchor of the S7-01 client pin
  (`tests/s7-01-replay-secure-integration-contract.test.mjs`): S4.
- **Backlog (BG-08):** no item admitted or closed; `QAN-BL-VIS-02` gets a progress note and stays `OPEN — UNASSIGNED`.

### 16.8 M-2

M-2 (`0203`, the v2 live-call clock marks, the Android capture clock) replaces the seam on a stacked Draft PR (§17).

## 17. REPLAY-COSMOS-01 RB-2 / M-2 — Direct Historical Binding (IMPLEMENTED, 2026-11-24)

**Slice:** `RB-2 / M-2 — IMPLEMENTED / READY FOR PO REVIEW — NOT MERGED` *(merged through PR #409 as `aed79e7c`,
2026-11-24; recorded by S4, §18)*. Draft PR on `replay/rb2-m2-clock-marks`,
STACKED on the S3 branch (`replay/rb2-s3-historical-availability`, §16): it merges after S3 or is retargeted to `main`
once S3 is merged. **Merge only on the Product Owner's explicit «ادمج».** A slice, not a phase or a task closure; S8B-07
stays open. Migration `0203` is **not hosted**. Every voice gate stays `DISABLED`; nothing is deployed or activated.

### 17.1 What M-2 delivers

- **`0203`** (database README): the slot statement `server_call_clock_slot_v1` (`service_role` only), the per-instance
  snapshots, the write-on-change marks, the post-call Pareto ranges, the compaction, and the seam
  `replay_call_certified_capture_ms_v1` replaced so that S3's read places a committed moment at its certified capture
  position. `0201` is byte-identical; `0202`'s read is untouched.
- **Protocol v2** ([QANDEEL_LIVE_CALL_PROTOCOL_v2.md](../voice/QANDEEL_LIVE_CALL_PROTOCOL_v2.md)): v1 plus CLOCK_MARK
  (server → phone) and MARK_ECHO (phone → server). v1's code and document are unchanged; the server selects v2 only when
  offered; a v1 phone, an older client and the S8B-06 fake gateway get exactly v1.
- **API** (`apps/api/src/voice/call/`): `LiveCallClockMarks` — ten staggered 100 ms slots (`slot = hash(callId) mod 10`),
  one slot statement per non-empty slot, the marks sent only after it resolves, a busy slot skipped (never caught up), a
  failed slot sends nothing and keeps its echoes and compactions for the next one; strict echo validation (known and
  outstanding on that connection, first answer, ≤ 10 s, not NOCLOCK, above the floor held at send, rising). No worker, no
  polling, no event routing: the timer runs only while the instance carries a v2 call or has something to persist.
- **Phone** (`apps/mobile/src/voice-call/`): v2 is offered only when the engine has `clockMark` (Android). iOS offers v1
  only and is never asked: **fail-closed**, its moments are `AFTER_END`. The session maps every mark to a token it never
  reuses, so an answer for a lost connection can never answer the new connection's mark of the same `seq`.
- **Android** (`modules/qandeel-voice-call`): `CaptureClockMarker` (pure Kotlin) answers with the first frame captured at
  least 100 ms after the mark arrived, timed by `AudioRecord.getTimestamp(TIMEBASE_MONOTONIC)` through the samples read
  (never the frame index); no echo before 10 consecutive consistent timestamps (200 ms); a missing or implausible timestamp
  restarts the count. No change to encoding, AEC, TTS, playout or the recorded audio.

### 17.2 The hold / resume correction

A hold releases the microphone and the capture clock then jumps by the held time; the HAL's frame position does not. So:
a hold answers every pending mark NOCLOCK at once and refuses new ones; a resume starts a new segment whose reference is
re-established from its own timestamps only (the pre-hold frame index is never continued, and a frame that merely looks
like the old clock does not carry stability over). `CallAudioEngine.resume` now publishes the new frame index BEFORE it
clears the hold, and a frame whose read spanned a hold is discarded — a pre-existing window in which the first frame read
after a resume could carry the pre-hold index is closed. Capture and playback never wait on a mark.

**Device finding (HONOR, 2026-11-24), fixed in this slice.** The HONOR's `AudioRecord` timestamp position restarts at 0
when the microphone restarts after a hold. The first candidate timed frames through the samples read since the recording
started, so every post-resume frame looked captured in the future: the marker failed closed and certified 0 of 98 marks
after a resume for the rest of the call (never early — safe, but the feature was dead after the first hold). The engine now
reads the same timestamp both ways (samples read since the segment started, and since the recording started) and the
marker takes the EARLIER plausible reading (`CaptureClockMarker.pick`): an instant taken too early only ever answers a mark
later, never earlier, so no platform behaviour is assumed. On the same device the old frame-index formula would have
placed post-resume frames 25–62 s off.

### 17.3 Declared re-anchors

`tests/s8b-05-live-call-contract.test.mjs` (the migration tail now ends with `0203`), `database/verify-migration-0194.mjs`,
`0195.mjs`, `0196.mjs` (their migration lists), `tests/s8b-06-native-audio-engine-contract.test.mjs` (the fake gateway
answers v1 to an offer list that contains v1), `database/tests/live-call-clock-marks-v1.test.mjs` (the contract script runs
the v2 protocol contract too), and the `voice_private` censuses of `database/verify-migration-0183.mjs`, `0185.mjs` and
`0186.mjs`, which count 0203's three new internals through `database/replay-rb2-census.mjs` only when 0203 is applied.
The S8B-06 change extends its fake-gateway check; it removes no assertion. Each carries a `RE-ANCHORED by S8B-07 RB-2 / M-2`
comment where a pin moved. As `verify-migration-0202` (§16.4), `verify-migration-0203` records the keys each governed
erasure of a fixture human releases, proves they were queued, and discharges exactly those erasure-queue rows (two per
run, objects that never existed), so it adds nothing due to the shared queue that the later storage proofs share.

### 17.4 Verification

Local, on PostgreSQL 17 and the HONOR ALI-NX1 (Android 15); evidence outside the repository in
`QANDEEL_REPORTS/S8B-07/CP2-A/REPLAY-LOCAL-02/amendment/rb2/evidence-m2-s3-impl/`. CI runs on the Draft PR's head.

- **Database:** `verify-migration-0203` (snapshot visibility of the writer transaction, contiguous prefix, write-on-change
  against identical unoptimized data, min-echo seam, duplicate / unknown / expired / out-of-order echoes, multi-instance
  isolation, RLS, cascades, governed erasure, census, idempotent compaction) and the re-anchored `0183`, `0185`, `0186`,
  `0194`, `0195`, `0196`, `0202` verifiers pass on a database carrying 0203.
- **Code:** Android JUnit 48/48 (`CaptureClockMarkerTest` 11), API voice jest 380/380, mobile jest 83/83, the v2 protocol
  contract 6/6, the S8B-05 / S8B-06 contracts.
- **1000-call load** (one laptop, 120 s, a commit every 10 s per call, 1 % echo loss): certification P50 673–703 ms, P95
  1143–1240 ms, P99 1239–2119 ms; 0 early, 0 ambiguous, 0 settled uncertified; compaction changed 0 positions and left 0
  marks; leftover rows 0 after governed erasure.
- **Baseline vs M-2** (interleaved B / L × 3, the unchanged S8B-05 CP3 harness beside the 1000-call load; medians):
  First Audio M0 P50 528 → 531 ms, P95 663 → 666 ms; M1 P50 593 → 603 ms, P95 782 → 810 ms; Live Focus P95 4507 → 4381 ms;
  commit P99 8.6 → 9.0 ms; event loop P99 21.3 → 19.8 ms; WAL 305 → 408 KB/s per 1000 calls (+34 %).
- **HONOR re-validation** (probe app around the candidate engine; holds at 20 s (5 s) and 40/45/50/55/60 s (2 s each), a
  reconnect at 75 s, a second mark at the same instant every 7th): speaker screen-on and earpiece screen-off, 136 marks
  each — 0 early, 0 certified during a hold, 94–96 of 96–97 certified after a resume, every token answered once, no frame
  before its vibrator command; the vibrator onset after a resume P50 62–72 ms (the earlier proof ≈ 71 ms). The run before
  the fix is kept as the FAIL it was (0 of 98 after a resume).

### 17.5 Deliberately not done

The Replay timeline does not consume the answer (S4). No export, MP4 or publishing (S5). No iOS certification. No Sweeper,
worker or schedule. Nothing is hosted, deployed or activated.

### 17.6 Residue

Admitted to the backlog (progress note on the open RB-2 item); none is a disposition:

- **MEDIUM — P99 certification latency under contention.** One of three interleaved runs (the voice harness on the same
  laptop) reached P99 2119 ms, over the 2 s gate: the slot statement slowed (P95 ≈ 100 ms) and 46 slots were skipped as
  busy. The two other runs gave 1239 and 1970 ms. To be measured on a production-like database before any activation.
- **LOW — First Audio M1 P95 +28 ms** (782 → 810 ms median; two of three M-2 runs above every baseline run; n = 68 per run).
  M0 and Live Focus unchanged.
- **LOW — WAL +34 %** while calls run (write-on-change already applied); after compaction no mark row remains.
- **MEDIUM — the moment completed by an assistant final waits for its sealing commit** (S3 §16).
- iOS: no certified placement (fail-closed, `AFTER_END`). 4G: **NOT TESTED**. Android devices other than the HONOR ALI-NX1:
  **NOT TESTED**. The Replay timeline does not consume the answer yet (S4); export and publishing (S5) not done.

## 18. REPLAY-COSMOS-01 RB-2 / S4 — Historical Availability Integration & Lane B Readiness (DELIVERED, 2026-11-24)

**Slice:** `RB-2 / S4 — DELIVERED / READY FOR PO REVIEW — NOT MERGED`. One Draft PR on
`replay/rb2-s4-historical-availability-integration`, from `main` at `aed79e7c`. *(2026-11-24, later the same day: the
display policy of §18.3 is superseded by §19, S4-CORRECTION-01, on the same Draft PR; this section is kept as written.)* **Merge only on the Product Owner's
explicit «ادمج».** A slice, not a phase or a task closure; S8B-07 stays open. No migration: `0201` – `0203` are unchanged
and **not hosted**. Every voice gate stays `DISABLED`; nothing is deployed or activated, and no user activation is claimed.

### 18.1 Authority and baseline

- **Authority:** the Product Owner's directive of 2026-11-24, "REPLAY RB-2 / S4: Historical Analysis Availability
  Integration & Future Incremental Understanding Compatibility" (S4-A – S4-F, one Draft PR).
- **Merged baseline:** RB-1 #404 `5ce3a70c`; S1 #405 `f45400a8`; S3 #408 `9fe16a55`; M-2 #409 `aed79e7c` (§15 – §17).
- **Design guardrail, not merged:** Draft PR #410's compatibility annex
  (`QANDEEL_S8B07_S4_INCREMENTAL_UNDERSTANDING_REPLAY_COMPATIBILITY_v1.md`, gap `QAN-BL-INTEL-06`). S4 reads it and does
  not change it.

### 18.2 What existed, and what S4 adds

| Existed (verified at `aed79e7c`) | Added by S4 |
|---|---|
| S3's `GET …/availability` on the Replay Media Service, and the phone's strict decoder; **no client call** | The GET in `transient-media-api.ts` through the AC-01 seam (header bearer, no token in the URL) |
| `presentationMapDigest` on the server only | The same digest on the phone, by the server's serialization; a golden value pinned in both suites |
| `availableAtMs: number \| null`, always `null` in production; one named guards-only policy | Typed availability (`RECORDED{atMs}` · `AFTER_END` · `UNRECORDED`) and a named `mode`: `CERTIFIED` or the pre-RB-2 policy |
| No binding of an answer to the held version and map | `bindReplayAvailability` and a per-opening source (`replay-availability-source.ts`) |
| The stage drew the guards alone over the audio clock | `stage-timeline.ts`: CERTIFIED, NEUTRAL (U-N) or ORDINAL_ONLY |
| No in-speech lane | `event-track.ts`: Lane B boundary, empty in every Replay |

### 18.3 The temporal rules, as implemented

- `disclosedAt(k) = max(availability(k), windowStart(k), completeAt(k), disclosedAt(k − 1))`: the guard line is unchanged.
  `Moment.completeAt` is unchanged. IN_RECORDING `{runIndex, fileMs}` becomes `runStartMs(runIndex) + fileMs`: the server
  already placed it AT OR AFTER the certified position (the end of a shortened HELD, never earlier); the phone re-maps
  nothing.
- **CERTIFIED** (a version with an audio clock): drawn only when its answer is bound to the very map the clock holds — same
  revision, same map digest, source windows named and pinned across answers, ledger watermark never lower, exactly the
  version's moments. One UNRECORDED moment (`UNESTABLISHED`, `BROKEN`, `ORDINAL_ONLY`, or not named) refuses the timeline.
- **NEUTRAL (U-N):** no map yet, an answer pending, refused, not found (revoked, deleted, retired, replaced) or unavailable,
  or a refused CERTIFIED timeline. The same clock and windows; no step, no opening knowledge, no tail. Never the last
  answer or the snapshot. The audio plays exactly as before; a fetch failure never reaches the clock.
- **ORDINAL_ONLY:** a version with no audio clock (V1, a V2 version of text alone) keeps the pre-RB-2 guards over its
  reading pace, labelled `UNESTABLISHED_PRESENTATION_GUARDS_ONLY` (D-RB2-12). It is never availability evidence: CERTIFIED
  refuses it.
- **AFTER_END** is `+Infinity`: listed after any scope, never drawn inside the Replay, never pulled onto its last frame.
  By monotonicity it also holds every later moment.
- **RANGE** opens only on knowledge certified at or before its start. Frames are causal at 30 fps. Play, pause, seek and
  restart only move t; the knowledge at t is a pure function of t. One request per opening; no per-frame access.

### 18.4 Lane B (IN_SPEECH_ATTENTION): readiness only

`event-track.ts` is the typed boundary a future producer would hand the Replay. A track is bound to the Replay, version,
revision and presentation map. Its events SET or WITHDRAW one subject, from USER or QANDEEL, several per window. Each is
disclosed at `max(availability, anchor, the previous disclosure on its subject)`, reduced purely on Lane A's clock with
Lane A's causal frames. UNRECORDED refuses the whole lane; AFTER_END stays outside; it never reads or changes K(TC).

Every Replay carries the empty lane, a no-op that returns the same state object at every t. Nothing produces, stores,
fetches or draws Lane B events: no DeepSeek or Speechmatics change, no INTERIM analysis, no migration or worker, no
attention UI, no Live Focus change. Its tests use labelled synthetic events. They are compatibility evidence, **not** live
incremental understanding. `QAN-BL-INTEL-06` stays open. The frozen timeline did not need to change for it, so no
amendment is requested; wiring it into the frame is the future producer's decision.

### 18.5 Declared re-anchors

- **S7-01** (`tests/s7-01-replay-secure-integration-contract.test.mjs`): the media client gains exactly one more Replay
  route, the availability GET. Previous pin: the playback route and exactly one `/replay/`. Now both routes are pinned
  verbatim, with exactly two `/replay/`, no other Replay word, and no token-like word in either. The negatives are kept, and
  three plants are added: a third route, a token in the URL, and the read made a write.
- **S7-03** (`tests/s7-03-replay-composite-visual-proof-contract.test.mjs`): the uncertified label is now the named
  policy written out. Previous pin: `options.unrecorded`. Its plant is kept, and new pins cover the CERTIFIED refusal,
  AFTER_END `+Infinity`, the neutral stage, audio means certified or neutral, and the world's use of `stage-timeline`.
  Six plants are added.
- **Mobile tests** `rb1-audio-clock`, `replay-cosmos` and the `replay-audio-world` fixture: input shape only (the typed
  availability, `mode`, and an availability seam in the fake API). No assertion changed.

### 18.6 Verification (local)

The new tests:

| Suite | Result | Covers |
|---|---|---|
| `rb2-s4-availability-binding` | 14 / 14 | digest, binding, client, source, wiring |
| `rb2-s4-historical-availability` | 19 / 19 | the rules of §18.3, on synthetic answers |
| `rb2-s4-lane-b-event-track` | 10 / 10 | Lane B |

Each new rule was also shown failing when reverted in place: the AFTER_END mapping, and a stage that masks an unbound
answer with the guards.

The existing suites:

| Suite | Result |
|---|---|
| Mobile jest (full, unloaded run) | 318 suites, 3983 / 3983 |
| Mobile `tsc` | clean |
| Mobile ESLint | 0 errors |
| API `replay-media` jest | 8 suites, 74 / 74, including the golden digest |
| S7-01 | 26 / 26 |
| S7-03 | 58 / 58 |
| S7-02 / S7-04 / S7-05 | all pass |
| S8B-07 CP1-B (service, worker, mobile playback, First Audio isolation) | all pass |
| RB-2 M-2 v2 protocol | pass |
| S8B-05 | pass |
| Return and temporal navigation | pass |
| INTEL-04 | pass |
| Task-closure governance | 25 / 25 |
| The 33 other contracts that read the locators, this record or the backlog | all pass |

Not run:
- `forward-safety` locally: it is slow and environment-bound on this Windows machine. API CI judges it.
- The M-2 1000-call experiments: not rerun, as directed. S4 changes nothing on the call path.
- The HONOR ALI-NX1 device proof: **NOT TESTED** until the PO's phone session.
- iOS: **NOT TESTED**.

### 18.7 Deliberately not done

- No S5 export or MP4.
- No CP2-A or CP2-B.
- No COSMOS drawing, camera or gesture change.
- No change to Live Voice or First Audio.
- No change to `0201` – `0203`, and no new migration.
- No end-of-Replay policy.
- No automatic retry of the availability read.
- No drawing of Lane B.
- Nothing is hosted or deployed.

### 18.8 Residue and Product Owner decisions

These are admitted as a progress note on `QAN-BL-VIS-02`. None of them is a disposition.

- **MEDIUM — the source-window digest is pinned, not independently checked.** The history wire carries none, so the
  phone pins it across answers. Its equality with the version is the server's guarantee: 0202 binds every row to it.
  Adding an additive history-wire field is a PO decision.
- **MEDIUM — one uncertified moment makes the whole Replay neutral, and one AFTER_END moment holds every later one.** This
  follows from K(k) ⊇ K(k − 1) and CERTIFIED (contract v1.1 §7). In practice:
  - an iOS-recorded call (M-2 iOS fail-closed: AFTER_END) shows no analysis during its Replay;
  - so does a version whose first certified moment is AFTER_END, such as analysis that settled after the call or text
    outside a recorded call.

  This is correct by the contract. Whether a per-moment policy is wanted is a PO decision.
- **LOW — one availability request per opening.** If it is unavailable, the opening stays neutral until the version is
  opened again. A bounded retry is a PO decision.
- **Open, unchanged:**
  - the end-of-Replay policy: the last moment completes at the audio's end and is listed after it;
  - assistant-final moments wait for their sealing commit (§16);
  - P99 under contention, First Audio M1 and WAL (§17);
  - iOS certification, 4G, and other Android devices.

## 19. REPLAY-COSMOS-01 S4-CORRECTION-01 — Replay Analysis Display Correction (DELIVERED, 2026-11-24)

**Slice:** `RB-2 / S4, corrected — DELIVERED / READY FOR PO REVIEW — NOT MERGED`, on the same Draft PR #413 and branch as §18.
**Merge only on the Product Owner's explicit «ادمج».** A dated superseding addendum: §18 stays as written; where this
section and §18 differ, this section binds. No migration (`0201` – `0203` unchanged, **not hosted**); every voice gate
stays `DISABLED`; nothing is deployed or activated.

### 19.1 Authority, and what it supersedes

- **Authority:** the Product Owner's decision on PR #413 of 2026-11-24 ("QANDEEL Replay recovery roadmap", the product
  north star for Replay) and the execution direction "S4-CORRECTION-01" of the same day.
- **Superseded:** §18.3's rule that an audio clock draws only CERTIFIED knowledge and that anything less is the neutral
  stage; §18.3's AFTER_END `+Infinity` ("never inside the Replay; by monotonicity it also holds every later moment"); the
  §18.8 MEDIUM residue "one uncertified moment makes the whole Replay neutral, and one AFTER_END moment holds every later
  one". The Product Owner's words: a Replay with authorised, valid historical analysis but an analysis-free stage solely
  because timing is uncertain **fails the product contract**.
- **Kept, in full:** authorisation, the strict decoding and binding of the availability answer (§18.2, S4-B), erasure,
  versioning, privacy and deletion; the S1 / M-2 / S3 certified evidence as the placement of choice where it exists; the
  speech guards (NO ANALYSIS BEFORE SPEECH); Lane B's empty typed boundary; RB-1's audio clock and presentation map; the
  camera plan; the COSMOS scene production. Nothing is invented: every drawn fact is a governed historical snapshot
  (S7-03), placed later or exactly, never earlier than its spoken source.

### 19.2 The corrected policy

Two questions, kept apart. **Eligibility** — is the analysis this authorised, viewable version's own? — is decided by the
history read (`history.ts`, the composite controller, the version's viewing state) and by one answer of the availability
source, NOT_FOUND (the version is not this person's current one: revoked, deleted, retired, replaced). It fails closed.
**Placement** — when is each eligible disclosure drawn? — is where certification helps and never gates.

| Case | Before (§18) | After (S4-CORRECTION-01) |
|---|---|---|
| A · every moment RECORDED, bound to the held map | CERTIFIED | **CERTIFIED**, unchanged: `max(availability, windowStart, completeAt, previous)` |
| B · valid history, no certified instant (UNESTABLISHED / BROKEN / ORDINAL_ONLY) | neutral: no analysis | **SOURCE_ORDER**: each moment after its own speech (an audio window's END; a text moment's display), after the knowledge before it; labelled `UNESTABLISHED_PRESENTATION_GUARDS_ONLY` |
| C · mixed: some certified, some not | neutral: no analysis | **SOURCE_ORDER**: every certified instant kept exactly; only the uncertified moment is placed by its speech |
| D · AFTER_END on a moment | that moment and every later one never drawn | the moment is placed by source order (no instant is invented for it); nothing before it is erased, nothing after it is suppressed; a disclosure at the presentation's end is the **closing display** |
| E · iOS (every moment AFTER_END: no capture certification) | a Replay with no analysis | the same **SOURCE_ORDER** map as B; nothing passed off as certified |
| F · NOT_FOUND (revoked, deleted, retired, replaced); a refused moment in the history read; a non-viewable version | neutral / no stage | **unchanged**: neutral / no stage. A refused or stale availability answer is never used for placement (no certified instant survives it), and never withholds eligible analysis |
| — · answer pending, refused, unavailable; no source (a bare clock); no map yet | neutral | **SOURCE_ORDER** (no map: the paced windows, t held at the moment shown) |
| — · text-only version (V1, or V2 of text alone) | ORDINAL_ONLY | **unchanged** |

The **closing display** (the end-of-Replay policy, open since RB-1): a disclosure that falls exactly at the presentation's
end — the last speech's knowledge completes there by its window or its certified instant — is the Replay's closing
knowledge (`timeline.closing`). It is never drawn on a frame inside the scope and never pulled into the last frame; it is
visible at t = durationMs only. In the app the stage reaches that instant when the audio clock reports the END of its last
run while the last moment is shown (`replayStageTime` → `END`) and the audio allowance (`REPLAY_STAGE_AUDIO_LAG_MS`,
300 ms, FC-0) has passed — a wall-clock delay of the end report, keyed on the clock's revision so a seek or restart starts
it over; it never advances the stage. A scope that ends before the presentation's end lists such a disclosure in
`afterEnd`, undrawn, as before. A video that shows the closing knowledge needs a closing frame after its last audio frame
(CP2-A's; not done here).

Nothing here claims an earlier provisional live attention change was recorded. In-speech understanding (several
developments inside a 90 – 120 s USER turn, corrections, QANDEEL-side updates) is Lane B's, produced by nothing today; it is
the next task (INTEL-LIVE-01 / `QAN-BL-INTEL-06`), and Lane B's boundary, tests and reduction are unchanged by this
correction.

### 19.3 What changed (the smallest diff), and what did not

- `timeline.ts`: CERTIFIED refuses any moment that is not RECORDED (AFTER_END included); under the named source-order
  policy an AFTER_END moment is placed by the guards exactly as UNRECORDED is (`recorded = null`; the step labelled
  non-exact, the moment reported in `unrecorded`); the end branch splits the **closing** knowledge (a disclosure at the
  presentation's end) from `afterEnd`; `knowledgeAt` / `knowledgeOnFrame` return the closing knowledge at or after the
  end and never before. The guard line `max(available, windowStart, completeAt, previous)` is untouched.
- `stage-timeline.ts`: the four kinds `ORDINAL_ONLY` · `CERTIFIED` · `SOURCE_ORDER` · `NEUTRAL`; NOT_FOUND alone is
  neutral; a refused CERTIFIED mode falls back to source order over the SAME typed inputs (certified instants kept).
- `presentation-clock.ts`: `replayStageTime` reports `END` on the clock's DONE for the last presented moment; comments.
- `ReplayCosmosWorld.tsx`: the closing settle (`useSettledAfter`, keyed on the clock's revision); the stage draws
  `t = durationMs` only after the allowance. How t moves otherwise is unchanged.
- Tests: `rb2-s4-historical-availability` re-anchored and extended (Cases B – F, mixed, the closing display, the in-app
  END, seek / restart purity, the drawn-map acceptance); `rb1-audio-clock` test 6 and 8 and the Lane B 120-second case
  re-anchored to the closing knowledge (each quotes its previous pin); the S7-03 contract re-pinned with four new plants.
- **Unchanged:** `replay-availability.ts`, `replay-availability-source.ts`, `replay-audio.ts`, `history.ts`,
  `event-track.ts`, the camera plan, the frame, the player, the audio clock, every migration, the API.

### 19.4 Before / After scenarios

| Scenario | Before | After |
|---|---|---|
| Android call, M-2 certified every moment | the map evolves at the certified instants | **identical** |
| Android call, one moment's commit certified after the recording (AFTER_END) — e.g. the final assistant sealing commit | that moment and every later one never drawn; the Replay ends on earlier knowledge | earlier moments at their certified instants; the final moment as the closing display once the audio has ended and the allowance passed |
| Android call, one moment UNESTABLISHED (ledger gap) | the whole Replay blank | every other moment at its certified instant; that moment after its own speech, labelled non-exact |
| iOS call (no capture certification: every moment AFTER_END) | the whole Replay blank | the map evolves in source order: each disclosure after its speech window ends, the last as the closing display |
| availability request fails (offline, BUSY) or arrives malformed / unbound | the whole Replay blank for that opening | the map evolves in source order; a later certified answer in another opening places it exactly |
| version revoked, deleted, retired, replaced (NOT_FOUND) | neutral | **neutral**, unchanged |
| **USER long turn (90 – 120 s continuous speech), then QANDEEL's reply** | with any uncertified moment: nothing at all | Lane A: K(USER turn) at the turn's end (certified, or by source order), K(reply) at the reply's end or as the closing display; nothing before the turn ends. **Still absent, by design:** the several understanding changes *during* the 120 s — Lane B, INTEL-LIVE-01's to produce; the empty lane and its seam are untouched |
| RANGE selection inside any of the above | opening knowledge only if certified | opening knowledge = what is disclosed at or before the start under the same policy; an end before the presentation's end lists later disclosures after it, undrawn |
| seek back / forward, restart | pure in t | pure in t (proved on the mixed timeline too); the closing settle restarts on a new clock revision |

### 19.5 Verification (local)

| Suite | Result |
|---|---|
| `rb2-s4-historical-availability` (re-anchored + extended) | 29 / 29 |
| `rb1-audio-clock` (tests 6 and 8 re-anchored) | 27 / 27 |
| `rb2-s4-lane-b-event-track` (Lane A expectation of the 120 s case re-anchored) | 10 / 10 |
| `replay-cosmos`, `rb2-s4-availability-binding`, the original-audio and replay-player suites | 275 / 275 across 16 suites (with the above) |
| Mobile jest (full, unloaded run) | 318 suites, 3993 / 3993 |
| Mobile `tsc` | clean |
| Mobile ESLint (replay-cosmos, original-audio) | 0 errors (2 pre-existing array-type warnings, untouched) |
| S7-03 contract (re-pinned; 4 new plants, 2 retired with the superseded rule) | 62 / 62 |
| S7-01 contract | 26 / 26 |

Negative proof, in place and reverted in place: with CERTIFIED's refusal restored to `=== 'UNRECORDED'` and AFTER_END
restored to `Infinity`, the Case D, Case E and closing-display tests fail; the S7-03 plants catch a timing gap made
neutral again, a NOT_FOUND version drawn, an AFTER_END moment given an instant, the closing knowledge pulled into the last
frame or shown before the end, and the closing drawn without the allowance.

Not run: `forward-safety` (API CI judges it); the M-2 call experiments (nothing on the call path changed); the HONOR
ALI-NX1 device proof and iOS — **NOT TESTED** (the HONOR Live + Replay proof is step 3 of the sequence).

### 19.6 Deliberately not done

No new PR chain; no migration; no hosted deploy; no live COSMOS change; no Live Voice or First Audio change; no video or
export (CP2-A / CP2-B); no Lane B producer, no INTERIM analysis, no attention UI (INTEL-LIVE-01); no retry of the
availability read; no broad CI repair (CI-SPEED-01 #411 / #412 untouched); no change to the history read's eligibility
rules; no history-wire field for the source-window digest.

### 19.7 The sequence fixed by the Product Owner

1. **S4-CORRECTION-01** — this change, on Draft PR #413.
2. **INTEL-LIVE-01 / `QAN-BL-INTEL-06`** — real in-speech understanding (provisional vs durable truth, ASR interim
   correction and negation, provenance, recorded eligible event history, the Lane B seam), its own governed task.
3. **HONOR** — one bounded Live + Replay real-device proof (a 90 – 120 s continuous Egyptian-Arabic story with ≥ 3
   developments and a correction, QANDEEL's reply; what is proved live, recorded, synthesised in fixtures, NOT TESTED).
4. **CP2-A** — video and synchronisation (the closing frame included).
5. **CP2-B** — export and sharing.

### 19.8 Residue (a progress note on `QAN-BL-VIS-02`; no disposition)

- **MEDIUM, unchanged** — the source-window digest is pinned across answers, not independently checked (§18.8).
- **LOW** — one availability request per opening (§18.8). Its weight is lower now: a failed request no longer blanks the
  Replay; it only loses exact placement for that opening.
- **LOW, new** — an answer that arrives while the Replay is already playing moves the stage from source order to
  certified placement; a certified instant later than the speech guard can briefly retract a disclosure drawn seconds
  earlier (honest, deterministic; typically before play reaches it, since the request is made when the map is held).
- **Closed by this correction:** the end-of-Replay policy (the closing display, §19.2).
- **Open, unchanged:** assistant-final moments wait for their sealing commit (§16); P99 under contention, First Audio M1
  and WAL (§17); iOS certification, 4G, other Android devices; the HONOR device proof.


### 19.9 Merge status and hand-over (a dated addendum, 2026-11-25; §18 and §19 kept as written)

- **Merged.** The Product Owner merged Draft PR #413 (S4 + S4-CORRECTION-01, final head `b5acae2a`, tests green) into `main`
  as `aa6fc0c8cd2fe023070df9bc8c19505b00bf783f` on 2026-11-25. Nothing is deployed; `0201` – `0203` are **not hosted**; the
  next migration is still `0204`. The whole RB-2 chain (S1 `f45400a8`, S3 `9fe16a55`, M-2 `aed79e7c`, S4 `aa6fc0c8`) is in
  `main`. The §19.8 residue stands unchanged.
- **Next task.** INTEL-LIVE-01 — Incremental In-Speech Understanding & Living Map Attention (`QAN-BL-INTEL-06`). Its CP0
  (execution contract and engineering readiness, 2026-11-25) is delivered for the Product Owner's review outside the
  repository, `E:/QANDEEL_REPORTS/INTEL-LIVE-01/CP0/INTEL_LIVE_01_CP0_EXECUTION_CONTRACT_v1.0.md`, and enters `docs/e2e/`
  at CP1 once approved. For this record it proposes, without implementing anything: a producer of real in-speech attention
  events during the call (FINAL segments only, never INTERIM; bounded DeepSeek evaluations; append-only rows whose commit is
  certified by the M-2 snapshots exactly as the 0201 ledger is); Lane B (§18.4, `event-track.ts`) as their consumer, with one
  required re-anchor — Lane B still carries the pre-correction rule "UNRECORDED refuses the track, AFTER_END stays outside",
  which CP3 must align with §19.2 (an uncertified event is placed at its anchor by source order, never dropped); a sibling
  read beside S3's answer (a declared S7-01 re-anchor to three Replay routes); and one new field on the frame's scene. Lane A
  (`timeline.ts`, `stage-timeline.ts`, `presentation-clock.ts`, the availability decoder and binding) is not edited by it.
  The video (S5 / CP2-A) consumes the same track and reducer later; nothing is analysed at export.
- **Sequence (unchanged):** INTEL-LIVE-01 → HONOR Live + Replay proof → CP2-A → CP2-B. HONOR ALI-NX1 and iOS remain
  **NOT TESTED** for S4.

---

## 20. INTEL-LIVE-01 CP3 — Lane B gets its producer (DELIVERED / READY FOR PO REVIEW, 2026-11-26; NOT MERGED)

This section is written under INTEL-LIVE-01 CP0 v1.0 §8.4. The authoritative account is the
[INTEL-LIVE-01 record](QANDEEL_INTEL_LIVE_01_IN_SPEECH_UNDERSTANDING_RECORD_v1.md) §10. This section only states what CP3
changes in Replay. §18 and §19 are kept as written.

**Authority.**
- The Product Owner's CP2 acceptance (2026-11-26).
- **D-CP3** (2026-11-26):
  - unhosted migration `0205`: one Replay-role read, no new table, `0204` unchanged;
  - non-exact placement approved under §19 and Lane B's actual production-time floor;
  - Lane A unchanged.

**The sibling read.**
- `0205` `server_read_replay_version_attention_v1` and the route `GET replay/:replayId/versions/:versionId/attention` sit
  beside S3's availability answer. They use the same authorization seam and the same ownership, CURRENT, deletion and
  consent guards.
- The answer is bound to the version's revision, the presentation map's digest and the pinned source windows.
- On the phone it has its own decoder, binding and source (`original-audio/replay-attention*.ts`), plus a port that sits
  beside the stage clock. `presentation-clock.ts` is not edited.

**The §19 re-anchor of `event-track.ts` (§18.4 superseded for Lane B).**
- The rule "UNRECORDED refuses the track, AFTER_END stays outside" is gone.
- §19.9's proposal to place an uncertified event at its anchor by source order is replaced by CP0 v1.1's rewritten C2
  and D-CP3: an uncertified event is placed at **the server's produced position**, written as
  `max(produced floor, anchor, previous on its subject)`.
- Such an event is never placed at its anchor alone and never deferred to the end of the turn.
- It is labelled `exact: false`.
- `AFTER_END` is the closing display, as in §19.2.
- A development outside every window of its own track is out.
- The operations are `SET / WITHDRAW / CONFIRMED / EXPIRED`.
- Nothing is certified, because `0203` certifies ledger prefixes only, so the certified branch is unreachable.

**The frame.**
- `frame.tsx` draws a Lane B state's stage over Lane A's (the D-5 marks through the Personal production chain) only when a
  lane exists and its state at t is not empty. Otherwise the frame is Lane A's, identical.
- A golden and a HEAD-versus-CP3 comparison over 105 instants prove that identity.
- `attentionOnFrame` gives the export's facts; the video is not built.

**Declared re-anchors.**
- S7-01: three Replay reads.
- S7-04: `0205` admitted as an approved later Replay migration.
- The S4 Lane B test rewritten for D-10.
- The migration-order pins of `0194` – `0196` and S8B-05.

**Not changed.**
- Lane A: `timeline.ts`, `stage-timeline.ts`, `presentation-clock.ts`, and the availability decoder and binding.
- The camera plan, the COSMOS renderer and §19's Lane A policy.
- `QAN-BL-VIS-02` stays `OPEN — UNASSIGNED` (CP0 v1.0 §8.4).

**State.**
- `0205` is not hosted; the next migration is `0206`.
- HONOR ALI-NX1 and iOS are **NOT TESTED** for Replay Lane B; see the INTEL-LIVE-01 record §10.3 and §10.7.
- The sequence is unchanged: INTEL-LIVE-01 → HONOR Live + Replay proof → CP2-A → CP2-B.

**CP3 R1 (2026-11-26, D-CP3-F2 approved by the Product Owner).** Each call's Lane B layer now ends at that call's own
presented boundary: the end of the last presented run of its recording, before the next `CROSS_RECORDING` pause or at
the presentation's end. This matches the live phone, which drops a call's layer when the call ends. Nothing of one call
is drawn in the next, and no provisional mark survives the closing display. The change is confined to Lane B
(`attention-lane.ts`, `event-track.ts`) and its tests. No event, instant or visibility duration is invented. Lane A,
`0205`, the API and COSMOS are unchanged. See the [INTEL-LIVE-01 record](QANDEEL_INTEL_LIVE_01_IN_SPEECH_UNDERSTANDING_RECORD_v1.md) §10.11.

### 20.1 At INTEL-LIVE-01's closure (CP4, 2026-11-26)

- **Accepted.** The Product Owner accepted CP3 + R1 on `755192c5` with a CP3-specific World gate exception (the INTEL-LIVE-01
  record §10.13). No Replay surface is exercised by the World gate; its protected-input equivalence is recorded there.
- **Carried to the HONOR Live + Replay proof**, mandatory and not claimed by any earlier evidence (that record §11.7):
  - **V-4:** Replay Lane B on HONOR ALI-NX1 with real playback. This is C8, the corpus call's Replay: marks at their floors,
    nothing at an anchor, nothing for `MISSED_*`, and `UNCOVERED_AT_END` showing Lane A only. It also covers each call's
    marks ending at its own boundary (CP3-F2, corrected in R1), binding consistency and visual fidelity.
  - **V-5:** a targeted iOS simulator Replay Lane B pass (D-CP3-iOS).
  - **V-6:** Lane B's stage-preparation cost (CP3-F6), with COSMOS opening speed and motion smoothness.
- **Kept:**
  - Lane B's instants are never exact (CP3-F1: `0203` certifies ledger prefixes only).
  - A tail SET settled at the same instant is never visible (CP3-F3; no timing invented).
  - The video is not built (CP3-F8): its facts (`attentionOnFrame`) are ready for this record's CP2-A.
- **Unchanged:** Lane A, `presentation-clock.ts`, the camera plan, the COSMOS renderer, §19's policy, `QAN-BL-VIS-02`
  (`OPEN — UNASSIGNED`).
- **Sequence:** INTEL-LIVE-01's merge decision → HONOR Live + Replay proof → CP2-A → CP2-B. S8B-07 is not closed.

### 20.2 After the HONOR Live + Replay proof (2026-11-27)

**Authority:** the Product Owner's "HONOR VALIDATION — PO DIRECTION" (2026-11-27). The evidence is in the
[INTEL-LIVE-01 record](QANDEEL_INTEL_LIVE_01_IN_SPEECH_UNDERSTANDING_RECORD_v1.md) §12.9.

- **Proven on HONOR (V-4 / C8, a real call):**
  - the original audio streamed `COMPLETE`;
  - `0205` returned 24 events, each from a `DEVELOPMENTS` evaluation or its settlement;
  - nothing for `MISSED_HANDOVER`, `REFUSED` or `DEFERRED_PERMIT`;
  - no floor before its anchor; no other call's marks inside the call;
  - play, pause and seek consistent.

  C8 is no longer PARTIAL. V-6 pan passed against the COSMOS-V5 baseline.
- **Still open from §20.1:**
  - V-5 (the iOS simulator Replay Lane B pass);
  - V-6's COSMOS opening speed;
  - Lane B's stage-preparation cost (CP3-F6), each to be measured separately.
- **Added to CP2-A's scope (Product Owner's observations O-3, O-4, O-5).** CP2-A must deliver, and prove on device:
  1. **A clear save confirmation and access to the saved Replay.** After saving a part, the person sees that it was saved and has a direct way to open it (O-3: the PO saw neither).
  2. **Continuous in-app playback across message boundaries.** The conversation plays as one continuous piece, not message by message (O-4).
  3. **One unified timeline** for the whole selected part.
  4. **Accurate seeking inside long speech**, not only at message boundaries (O-5: a seek inside a long message landed at its start).
  5. **The original audio with a synchronized map** throughout.
  6. **Continuous video generation** from the same timeline (the CP3-F8 facts, `attentionOnFrame`, are ready).
- **Deferred observation O-6:** the first pinch-zoom is not centred on the conversation's content; a further zoom corrects it. COSMOS is not reopened and its renderer is unchanged; escalation only on evidence of a regression.
- **Sequence:** the PO's review of the INTEL-LIVE-01 consolidated diagnosis → CP2-A → CP2-B. S8B-07 is not closed.

### 20.3 Return to Replay: the remaining CP2-A scope (2026-11-27)

**Authority:** the Product Owner's "RETURN TO REPLAY / SEMANTIC RELEASE BLOCKER" (2026-11-27). The [INTEL-LIVE-01
record](QANDEEL_INTEL_LIVE_01_IN_SPEECH_UNDERSTANDING_RECORD_v1.md) §12.11 records it.

- **Replay development resumes** at CP2-A. The unresolved semantic quality (H-3, O-2 → `QAN-BL-INTEL-07`) and live TTS
  capacity (H-TTS → `QAN-BL-VOICE-10`) do **not** block it. They are production release blockers.
- **What Replay must do:** reproduce faithfully the authorized knowledge and audio that exist. Its correctness is judged
  independently of the upstream understanding's quality.
- **Test inputs:**
  - valid semantic fixtures and previously accepted knowledge evidence (the C8 corpus call; the REPLAY-LOCAL fixtures);
  - recorded audio or controlled fixtures, never a live TTS dependency.
- **H-3 is not concealed:** a topic the analysis never established is shown absent, never fabricated.

**The remaining CP2-A scope.** Only what affects Replay's correctness and usability is listed, each item against what is
already on `main`:

| # | Item | On `main` already | Remaining |
|---|---|---|---|
| R-1 | O-3: a clear save confirmation and direct access to the saved Replay | saving a part (CP1-B) | the confirmation and the access path, with a Copy Gate for new wording |
| R-2 | O-4: continuous in-app playback across message boundaries | the presentation clock (RB-1, `presentation-clock.ts`); original audio playback (CP1-B) | one continuous player over the whole selected part |
| R-3 | O-5: one unified timeline and precise seeking inside long speech | message-level seeking; Lane A placement (RB-2 S1 – S4) | seeking to any instant inside a message, map state recomputed at that instant |
| R-4 | Original user and QANDEEL audio | in-app original audio (CP1-B); a two-voice phone mix proven on synthetic data only (REPLAY-LOCAL-02) | both voices in the production video path |
| R-5 | Accurate synchronization of audio and map developments | Lane A (certified or source-order placement, §19); Lane B (§20); C8 proven in-app on HONOR | the same facts on video frames (`attentionOnFrame`, CP3-F8); RB-1's audible A/V on a real device (§7 C, NOT proven) |
| R-6 | Continuous video generation | a synthetic on-device export proof (H.264 Main@4.0, AAC; REPLAY-LOCAL-01 / 02) | the production export engine on the CA-RL-01 route; the label-font route; F2 (causal frame rule); VG-CP2A |
| R-7 | Replay-specific iOS and performance validation | — | V-5 (iOS simulator Replay Lane B pass); V-6 opening speed and Lane B stage preparation (CP3-F6); the CP1-B synthetic MP4 device proof (transferred to CP2-A V-I) |
| R-8 | COSMOS visual fidelity and performance preservation | the COSMOS Replay map (REPLAY-COSMOS-01); V-6 pan PASS on HONOR | `QAN-BL-VIS-02`'s close condition: in-app Replay verified against the exported video on a real device (CA-RL-01 row N) |

CP2-B (export and sharing) follows CP2-A unchanged.

**Classified as the Product Owner directed:**
- **Replay development blockers:** only the Product Owner's open CP2-A decisions:
  - CP2-A execution authorization;
  - CA-RL-01's decisions A – G (the on-device export route);
  - the label-font route;
  - F2;
  - VG-CP2A.

  Nothing semantic and nothing about TTS blocks it.
- **Production release blockers:**
  - the two new ones, `QAN-BL-INTEL-07` (CRITICAL) and `QAN-BL-VOICE-10`;
  - existing ones, unchanged: `QAN-BL-INTEL-06` `VALIDATION — OPEN`; `QAN-BL-INTEL-05` (handled before the live analysis
    launches); the hosted-deployment items (`QAN-BL-PROD-11`, `QAN-BL-PROD-12`; `0201` – `0205` not hosted); every voice gate
    `DISABLED`.

  No production deployment while either mandatory blocker is open.
- **Deferred improvements, not reopened:**
  - O-6 (the first pinch-zoom);
  - the COSMOS first-tap limitation (SE-FU-1 class);
  - V-8's unexplained 2.36 s frame, kept visible.

**Preserved, not repeated:** HONOR's C8, historical binding, original audio and reconnection evidence (§20.2).

**Not reopened:** COSMOS, CALL-ATTR-01, and the completed Replay checkpoints (CP1-A, CP1-B, RB-1, RB-2 S1 – S4).

**Next execution step:** **CP2-A.1, in-app Replay correctness (R-1 – R-3, with R-5's in-app part):**
- one continuous player and one unified timeline over the selected part;
- precise seeking inside long speech, on the existing presentation clock;
- the save confirmation and access.

It is tested on fixtures and the C8 evidence, with real iOS simulator interaction (BG-10) and one HONOR pass. It needs the
Product Owner's execution authorization and a Copy Gate for R-1's wording. Then **CP2-A.2, video (R-4 – R-6, R-8)**, after
the CA-RL-01 decisions; R-7's measurements join the checkpoint each one belongs to. S8B-07 is not closed.

## 21. S8B-07 CP2-A.1 — Continuous In-App Replay (CLOSED / MERGED 2026-11-28 as `3a6384b7`, with PO-approved exceptions, §21.13; delivered 2026-11-27)

**Authority:**
- the Product Owner's "EXECUTION AUTHORIZATION — S8B-07 CP2-A.1" (2026-11-27). CP2-A is split into three tasks:
  - CP2-A.1: continuous in-app Replay;
  - CP2-A.2: continuous video;
  - CP2-B: export, download, sharing and Public World publishing.

  CP2-A.1 covers R-1 / O-3, R-2 / O-4, R-3 / O-5, the in-app part of R-5, and the applicable Replay iOS and performance
  validation. It is one implementation PR with one execution checkpoint.
- the Product Owner's "CP2-A.1 COPY GATE APPROVED" (2026-11-27), §21.5.
- the Product Owner's "CP2-A.1 FINAL VALIDATION AND CORRECTION" (2026-11-27), within the same PR and checkpoint:
  1. diagnose the iOS Replay gate's failures from their own evidence and correct the actual cause, without weakening
     the acceptance criteria (§21.9);
  2. the unified timeline visible and usable before the first Play, on the existing preparation and presentation clock,
     with no second timing authority and no slower opening (§21.3);
  3. one consolidated HONOR acceptance session prepared (§21.10);
  4. PR #417 kept separate at `bbc0335d`, both PRs reconciled to the 116 registered items, and the actual results here.

The remaining-scope table (R-1 – R-8) and the observations O-3 – O-5 are §20.2 – §20.3 above. They come from the
documentation PR #417, which stays separate, Draft and unchanged at `bbc0335d`. This PR carries that commit by a merge
(`ff4de20b`), so either merge order keeps `QAN-BL-INTEL-07`, `QAN-BL-VOICE-10` and their evidence. The PR branch is
`replay/s8b-07-cp2a1-continuous-replay`, from `main` at `b842fd0d`.

**One timing authority; nothing new keeps time:**
- RB-1's presentation clock (`replay-cosmos/presentation-clock.ts`: TEXT / PAUSE / RUN blocks over the audio map) stays the
  only map from a place to an instant.
- The original-audio clock (`replay-audio-clock.ts`) stays the only place of the audio.
- The player's paced moments keep their reading pace.

CP2-A.1 adds pure functions of that clock and one step through the existing owners. Unchanged: historical binding, Lane A,
Lane B, C8, the COSMOS renderer, the camera plan and the original audio.

### 21.1 R-1 / O-3 — saving is confirmed, and the saved Replay opens directly

- **The likely cause of O-3:** the saved line was removed whenever the conversation's completed replies grew. That happens
  often around a call, so the line could vanish before it was read.
  - Now the "saved" line stays until the reader opens the entry again, takes its action or dismisses it.
  - Only the "not available" line still goes when the conversation moves on.
- **While saving:** the selection bar shows RS-03 instead of the count.
- **When a save fails** (not admitted, or refused for another reason): RS-04 with RS-05, and RS-05 saves again. Nothing is
  shown as saved.
- **After a successful save:** RS-01, with one action, RS-02, which opens the exact Replay just saved (`openSaved`).
- A part that reaches the open head keeps S7-02's own line and has no action, as before.
- The line is compact and works right to left and left to right. No new screen and no blocking dialog.

### 21.2 R-2 / O-4 — one continuous presentation

- From one Play, the player passes every moment of the part in order, to the end, with no second touch:
  - text at its reading pace;
  - the audio of each recording;
  - the pause between recordings.
- A text moment keeps its elapsed time across a pause. Play resumes it where it stopped, not from its start.
- One function, `replayMomentPaceMs`, times the text moments. The player, the timeline and the stage all use it.
- **In the last moment** (final validation): Play continues from a place the reader stepped to while held, or from a
  pause part-way through. Before this, it started again from the first moment. Only a part played to its end starts
  again from the first moment, as S7-04 does.

### 21.3 R-3 / O-5 — one timeline of the whole part, and seeking anywhere on it

- One line under the moment spans the whole part on the presentation clock. It is labelled with the Replay's own name
  (`replayName`, S7-02, APPROVED).
- Two pure functions of that clock draw and seek the line:
  - `replayTimelinePosition` gives the place shown:
    - inside a text moment, the reading position;
    - inside a run, the audio place (no stage lag);
    - after a text moment is read, it follows the clock to the next window;
    - at DONE, the end.
  - `replayTimelineTarget` gives the moment and offset of an instant:
    - inside a text moment, that moment and the offset;
    - in the pause before a recording, that recording's first window;
    - inside a run, the latest window started at or before that instant.
- **Seeking inside long speech lands at that instant, not at the message's start (O-5):**
  1. The player's new `seekTo(ordinal, offsetMs)` passes the target to the clock source.
  2. The audio clock places the engine at the window's start plus the offset, whether playing or paused.
  3. While paused, the engine is still placed, so the stage draws that instant and Play continues from it.
  4. If the map is not known yet, the offset is kept and applied when the map arrives.
- **The line is there before the first Play** (final validation, item 2). The delivered head drew it only after the first
  Play, because the map that gives the part's length came with the playback set. The smallest solution on the existing
  clock:
  - **Server:** one owner-scoped read of the version's map, `GET /replay/:replayId/versions/:versionId/map`. It is
    0196's existing read and `buildPresentationMap`, the same map the set answers with. It asks for no set, starts no
    job, holds no lease and reads no audio. No migration.
  - **Mobile:** the Replay audio source reads it once per opening, without awaiting it. The opening is not delayed: the
    player opens and shows its first moment exactly as before. The clock keeps the answer as a preview (`prime`) that
    only the timeline reads (`timelinePlan`).
    - The audio, the stage and both lanes still read the set's own map, which replaces the preview the moment it is held.
    - A preview that does not describe these moments is ignored.
    - Without an answer, the line appears at the first Play, as before. Nothing is invented.
  - **The timing authority is unchanged:** the same `replayPresentationClock` over the same map lays the line out.
  - **A step before the first Play** shows that place on the line (the clock's `pending`), asks for nothing, and is
    where the first Play starts the audio.
  - **While that first Play prepares** (about 2 s on the synthetic world), the clock's `place()` reports the chosen
    place. Before, it reported the start of the recording, so the line and the stage went back and then forward again.
    Found by the gate's mirror test; corrected in the clock itself, so the stage follows the same place.
- The client's Replay routes become four. S7-01's media-client pin is re-anchored, declared in its own header: four
  routes pinned verbatim, plus two plants (a token in the map URL; the map read as a write).

### 21.4 R-5 (in-app) — the map follows the same time

- An audio moment's stage already follows the audio clock's place (RB-1, with its 300 ms audio allowance).
- **A text moment's stage now follows the player's own paced time** (`pacedElapsed`), the same time the timeline shows.
  - This replaces a separate timer in the COSMOS world.
  - When a text moment is paused, resumed or seeked, the stage draws the instant the player is at.
- What is drawn is unchanged: certified or source-order placement (§19) and Lane B (§20). Nothing is fabricated.

### 21.5 Copy Gate — S8B-07 CP2-A.1 COPY GATE — CLOSED — 2026-11-27

Reconciled with the existing registries; nothing is duplicated and no approved row changed.

| ID | Arabic | English | Where |
|---|---|---|---|
| RS-01 | حُفظ الجزء المختار لإعادة العرض | The selected part has been saved for Replay | **The existing S7-02 row `savedPart`, reused verbatim:** «حُفظ الجزء المختار لإعادة العرض.» / "The selected part was saved for a Replay." Its full stop and its approved English are kept. |
| RS-02 | فتح إعادة العرض | Open Replay | New, in `replay-entry/save-copy.ts`. The action on the saved line; it replaces S7-04's «معاينة» there. The player's own «معاينة» is unchanged. |
| RS-03 | جارٍ حفظ إعادة العرض… | Saving Replay… | New, in `save-copy.ts`. |
| RS-04 | تعذّر حفظ إعادة العرض | Replay couldn't be saved | New, in `save-copy.ts`. |
| RS-05 | إعادة المحاولة | Try again | **The existing row `tryAgain`, reused verbatim.** |

The Product Owner approved all five in Arabic and English (2026-11-27). The S7-02 registry keeps its 16 rows. The S7-02
and S7-04 Copy Gates stay CLOSED.

### 21.6 Tests

- **Final validation and correction (2026-11-27), on the correction tree:**
  - Mobile Jest 327 / 327 suites, 4 086 / 4 086 tests. `tsc` is clean in both apps. ESLint reports nothing new.
  - API Jest 353 / 353 suites, 7 938 passed (1 skipped, as before). The route census classifies the map read as
    `AUTHENTICATED`, like the availability read; the first full run had caught it unclassified, and it is now listed.
  - New:
    - `cp2a1-continuous-replay.test.ts`, now 16 tests:
      - the line before Play from the map read alone;
      - a step before Play, forward and backward, then Play from there;
      - the chosen place held while the first Play prepares;
      - no map answer means no line;
      - a stray map is ignored, and the set's map wins;
      - Play in the last moment continues from a held step or a pause part-way.
    - `replay-audio-views.test.tsx`: the line before Play, and none without a map, in Arabic and English.
    - `cp2a1-proof-monitor.test.ts`, now 6 tests: the gate's sequences mirrored exactly, with the landing places.
    - The service spec's map read: the answer, no set asked, and the refusals.
  - **Negative proofs**, each reverted in place and then restored:
    - the timeline reading `plan` instead of `timelinePlan`: 4 tests fail;
    - the position ignoring `pending`: 2 fail;
    - Play in the last moment always restarting: 2 fail;
    - `place()` ignoring the chosen place while preparing: 2 fail.
  - Root contracts: the full suite 1 904 / 1 904. The CP2-A.1 contract has 6 tests, pinning the map route, the preview's reach, the one-flow
    sequences and the tolerances. A planted looser tolerance fails it. S7-01 has 30 / 30 after its declared
    re-anchor. The governance contract has 25 / 25.
- **Mobile (Jest), on the delivered tree (`eda0482f`):** every suite passed. New and changed suites:
  - `original-audio/__tests__/cp2a1-continuous-replay.test.ts` (9 tests):
    - the layout;
    - the targets and their round trip;
    - the position rules;
    - continuity over the whole part: monotonic, no step over 400 ms, from 0 to the end;
    - seeking while playing;
    - seeking while paused: the stage time at that instant, and Play continuing from it;
    - a text moment paused and resumed;
    - seeking inside a text moment;
    - the refusals.
  - `replay-audio-views.test.tsx`: the one timeline under the moment, in Arabic and English, and seeking on it.
  - `replay-entry-controller.test.ts` and `replay-entry-surface.test.tsx`: the saved line kept, RS-03, RS-04 with RS-05,
    and a second save after a refusal.
  - `s7-04-replay-player.test.tsx`: RS-01 and RS-02 on the production composition.
  - `integration/__tests__/cp2a1-proof-monitor.test.ts` (4 tests): the iOS gate's readout, over the same fixture world.
- **Negative proof:** with `seekTo`'s step to the clock source and the paced elapsed time reverted in place, 4 of the new
  tests failed. Restored, they pass.
- **Root contracts:**
  - `tests/s8b-07-cp2a1-continuous-replay-contract.test.mjs` is new and wired in Mobile CI. It pins the RS rows in the code
    and here, the kept saved line, the one timing authority and the iOS gate.
  - Every existing Replay contract (`s7-0*`, `s8b-07-*`, `rb*`, `replay*`) passes unchanged.

### 21.7 iOS — the iOS Replay gate (BG-10; the PO's iOS validation policy of 2026-11-18)

No iOS gate exercised the Replay (V-5 was open), so CP2-A.1 adds one: `.github/workflows/ios-replay-gate.yml` and
`scripts/ios-replay-gate/`.
- It builds a proof Release app, `S807Cp2a1ProofRoot.tsx`, through one recorded change of the manifest's `main`, behind
  `S807_CP2A1_PROOF=1`.
- It drives that app on the iOS 26.5 simulator by real touch, in BG-10's three cells: iPhone 17 English, iPhone 17
  Arabic, and the small iPhone in English.

| Case | What is asserted |
|---|---|
| J-SAVED-LINE | After a part is chosen and saved on the production composition (the S7-04 proof world), the saved line shows RS-01. |
| J-OPEN-ACTION | Its one action shows RS-02. |
| J-OPENS-SAVED | That action opens the Replay player. |
| C-TIMELINE | **Before the first Play:** one line of the whole part (the Replay's name, 22.5 s), at 0.0 s, nothing played. |
| C-PLAY-THROUGH | One Play passes moments 1-2-3-5-6 (text, audio, audio, text, another recording) to the end. The place never goes back or jumps. |
| C-SEEK-PLAYING | While playing (in the long turn, moment 3), a step **back** at 25 % of the line lands inside moment 2, then a step **forward** at 90 % lands inside the second recording (moment 6). Each lands within −0.25 / +1.0 s of the instant the tapped point really is. The part continues to its end without a break. **Precondition**, read from the player's state at each touch (`at=`): the step back was taken while playing in moment 3 (7.5 – 12.5 s), and the step forward while playing before 90 %. If Maestro delivered a touch too late for that, the case is NOT TESTED, with its timing. A touch that finds the part held part-way, with nothing pausing it, is FAIL. |
| C-SEEK-HELD | Paused part-way (wherever the Pause falls), a step into the text moment 5 at 60 % is drawn there. Then a step **back** at 50 % lands inside the long turn (moment 3), and a step **forward** at 80 % lands inside moment 6. Every touch is taken held. Each landing is within ±0.3 s, the visited order ends 5-3-6, and the place stays put for 2 s. Play continues from the last step to the end without a break. |
| C-SEEK-BEFORE-PLAY | Before any Play, a step at 50 % is shown inside moment 3 (±0.3 s) with nothing playing. Play continues from there, 3-5-6, to the end without a break. |
| IOS-NATIVE-AUDIO | **NOT TESTED by construction:** the continuous scene uses the labelled synthetic player, which makes no sound. |

- The continuous scene runs in real time: the shipped player and the shipped original-audio surface, over the player
  tests' synthetic Replay Media Service.
- A one-line validation readout reads the place with the timeline's own functions. It records where each step landed
  (`lands=`: the place shown 300 ms after the step), and the player's state when each step was taken (`at=`: `p` playing
  or `h` held, and the place).
- Each timed flow keeps Maestro's own timing of every command (`<flow>.timing.txt`: kind, status, start, duration; no
  screen content).
- `results.tsv` holds one row per case, its detail on one line, and the runner validates it against the exact case set
  before it is judged.
- **Accuracy is judged from the point actually tapped.** Maestro takes whole-percent screen points only. The runner
  computes the instant that point really is, exactly as the line computes it from a touch (the 17 pt aperture at each
  end; right to left in Arabic), and judges each landing against that instant. On the run's own hierarchy those
  instants are 5.6 / 11.2 – 11.3 / 18.0 – 18.1 / 20.1 – 20.3 s in every cell, each inside the intended moment.
- **Each timed sequence is one Maestro flow:** Play, a moment reached, a step. A Maestro start takes 10 – 30 s on the
  runner, longer than the part itself (§21.9).
- Every case is PASS, FAIL or NOT TESTED, and nothing is retried.
- The results of the PR's runs are recorded in §21.9.

### 21.8 Not done, and kept

- **The device pass** (HONOR, and the real audio on a device) is left for the Product Owner's return, as directed. No
  device result is claimed.
- **Not in CP2-A.1:**
  - CA-RL-01's decisions A – G, the label-font route, F2 and VG-CP2A (all CP2-A.2);
  - export and sharing (CP2-B);
  - prompt, O-2, provider, TTS or quota changes;
  - paid calls;
  - hosted deployment.
- **Kept:**
  - HONOR-CORR-01 suspended;
  - `QAN-BL-INTEL-06` `VALIDATION — OPEN`;
  - the production release blockers (§20.3 on PR #417);
  - COSMOS, CALL-ATTR-01 and the completed Replay checkpoints, not reopened.
- **Performance:**
  - CP2-A.1 adds a 100 ms redraw of one line while playing, and replaces the COSMOS world's text-moment timer with the
    player's paced time.
  - COSMOS opening, rendering, panning and gestures are unchanged and stay under the World gate.
  - The map read before Play is one small GET per opening, not awaited. It starts no job and reads no audio, so it does
    not delay the opening and costs no media work.
  - V-6 (opening speed and Lane B stage preparation) is not measured here. It is part of the HONOR session (§21.10).

### 21.9 CI on the Draft PR

**Round 1 — head `eda0482f` (the delivered implementation):**

| Run | Workflow | Result |
|---|---|---|
| 46007215782 | API CI | PASS |
| 46007215803 | Mobile CI (the contract gate, both Release builds, both simulator boot smokes) | PASS |
| 46007215785 | iOS World gate | PASS in all three cells (iPhone 17 ar, iPhone 17 en, the small iPhone en) |
| 46007215812 | iOS Replay gate | FAIL in all three cells |

The Replay gate's cases on `eda0482f`:

| Case | iPhone 17 en | iPhone 17 ar | small iPhone en |
|---|---|---|---|
| J-SAVED-LINE, J-OPEN-ACTION, J-OPENS-SAVED | NOT TESTED | NOT TESTED | NOT TESTED |
| C-TIMELINE | PASS | PASS | PASS |
| C-PLAY-THROUGH | PASS (`visited=1-2-3-5-6 cont=OK max=0.1 end=1`) | PASS (same) | PASS (same) |
| C-SEEK-PLAYING | FAIL (`seeks=0`) | FAIL (`seeks=0`) | FAIL (`seeks=0`) |
| C-SEEK-HELD | FAIL (`seeks=0`) | NOT TESTED | FAIL (`seeks=0`) |
| IOS-NATIVE-AUDIO | NOT TESTED (by construction) | NOT TESTED (by construction) | NOT TESTED (by construction) |

**Diagnosis, from the run's own logs, hierarchy dumps and readouts (no rerun was needed to establish it).** Every
failure belongs to the proof harness, not the product:
- **J cases.** Maestro refused the reveal flow before any touch: `Incorrect Format: direction at reveal-tap.yaml:8:16`.
  Maestro takes no variable in `direction:`. The hierarchy dump of the same instant shows all six selectable messages
  on screen, enabled, in both screen sizes. Corrected: one flow per direction.
- **No step was ever delivered** (`seeks=0`). Maestro rejects a decimal screen point:
  `NumberFormatException: For input string: "65.9"` (and "45.3", "24.6", "65.3", "44.9"). Corrected: whole-percent
  points, with accuracy judged from the instant the tapped point really is (§21.7).
- **The part had ended before the step.** Each Maestro start took about 25 – 30 s on the runner, against a 22.5 s part.
  So C-SEEK-PLAYING's step came after the end (`end=1`).
- **The "pause" restarted the part.** C-SEEK-HELD's pause tap came after the end, so it was a Play that restarted the part
  (`visited=1-2-3-5-6-1-2-3-5-6 cont=BROKEN`). In Arabic it left the part playing (`play=1`), so the case was NOT TESTED.
  Corrected: each timed sequence is one flow (§21.7).
- **What the product did is correct where it was reached.** C-TIMELINE and C-PLAY-THROUGH passed in every cell with real
  data: one continuous piece, a largest step of 0.1 s, and no break. That evidence is kept.

**Two product defects the corrected harness would have met,** found first by mirroring its sequences in the readout's
own test (`cp2a1-proof-monitor.test.ts`), and corrected (§21.2, §21.3):
- Play after a held step into the last moment started again from the first moment.
- While the first Play prepared after a step before Play, the line and the stage went back to the recording's start.

The acceptance criteria are not weakened. The same cases remain, and C-TIMELINE is now asserted before the first Play.
C-SEEK-PLAYING and C-SEEK-HELD now each assert a step backward and a step forward, with a landing tolerance. C-SEEK-BEFORE-PLAY
is added. The tolerances and the one-flow sequences are pinned by the CP2-A.1 contract.

**Round 2 — head `3e5e2b49` (the final-validation correction):**

| Run | Workflow | Result |
|---|---|---|
| 46037104980 | API CI | PASS |
| 46037105014 | Mobile CI | PASS |
| 46037105052 | iOS World gate | FAIL: **not** an all-cells PASS (below) |
| 46037104976 | iOS Replay gate | FAIL in all three cells (below) |

The World gate on `3e5e2b49` (46037105052):
- **iPhone 17 en: CANCELLED**, with no results file.
- **The small iPhone: FAIL.**
  - Every case reached passed, except these, which were NOT TESTED:
    - U-LAND: Maestro could not turn the simulator (`setOrientation`);
    - S-EMPTY, U-EMPTY and P-LAND, whose screens did not open after it;
    - X-PAN-ZOOMED: no unambiguous visual match of node cores.
  - NOT TESTED is not PASS.
- **iPhone 17 ar: FAIL**, in one case.
  - X-PAN-AFTER-PINCH: the shift measured from the screenshots was −88 pt against an expected −120; the worst pair was off
    by 32 pt.
  - Every other case passed, including S-LAND, the twelve native XCUITest cases and X-ANCHOR.
- **No COSMOS regression is established, and no COSMOS code is changed.**
  - Nothing in this PR can reach the world maps those cases exercise: only Replay code imports `replay-cosmos/`.
  - Between `eda0482f`, where every World gate cell passed, and `3e5e2b49`, only Replay files changed.
  - X-PAN-AFTER-PINCH is the screenshot analyser's measurement. Its native counterpart,
    `testPersonalPinchStepsInAndThePanStillMovesTheWorld`, passed in the same cell.
  - The failure stands as recorded. It is not counted as a PASS.
- **No earlier World gate evidence is reused for this PR's later heads.** `eda0482f` was every-cell PASS, but the Replay
  files changed since then are a protected surface (`world-gate-impact.mjs`: `RUN`), so the gate runs every cell again.
  The evidence of 46037105052 is kept as recorded.

The Replay gate's cases on `3e5e2b49`:

| Case | iPhone 17 en | iPhone 17 ar | small iPhone en |
|---|---|---|---|
| J-SAVED-LINE, J-OPEN-ACTION, J-OPENS-SAVED | NOT TESTED | PASS | PASS |
| C-TIMELINE | NOT TESTED | PASS | PASS |
| C-PLAY-THROUGH | NOT TESTED | PASS (`visited=1-2-3-5-6 cont=OK max=0.1 end=1`) | PASS (same) |
| C-SEEK-PLAYING | NOT TESTED | FAIL (`lands=5.6,20.2 visited=1-2-3-5-6-2-6 play=0 end=0`) | PASS (`lands=5.8,20.3 visited=1-2-3-2-6 end=1`) |
| C-SEEK-HELD | NOT TESTED | FAIL (`lands=11.4,18.0 visited=1-2-3-5-6-3-6`) | PASS (`lands=11.2,18.1 visited=1-2-3-5-3-6`) |
| C-SEEK-BEFORE-PLAY | NOT TESTED | PASS (`lands=11.4 visited=3-5-6 end=1`) | PASS (`lands=11.2 visited=3-5-6 end=1`) |
| IOS-NATIVE-AUDIO | NOT TESTED (by construction) | NOT TESTED (by construction) | NOT TESTED (by construction) |

**Diagnosis, from the run's own results, logs and readouts:**
- **iPhone 17 en: environmental.** The Maestro download failed (`curl: (6) Could not resolve host: github.com`) before
  any case ran. Corrected: the download (never a case) is attempted up to four times, and the archive is still verified
  against its pinned SHA-256.
- **Small iPhone: every case passed, and the file was malformed.** The label query behind J-SAVED-LINE returned three
  matching lines. `result()` wrote them raw, so two lines became rows with no result, and the judging step counted them
  as not PASS. Corrected: the detail is written on one line, and `results.tsv` is validated against the exact case set
  (header, nine cases in order, three fields each, a known result). A regression proof in the CP2-A.1 contract runs the
  same `results.sh` on a three-line detail and on the malformed file itself. With the fix reverted in place, the proof
  fails.
- **iPhone 17 ar, C-SEEK-PLAYING: the touches came after the end.** Both landings were inside their tolerances, and the
  place never broke (`cont=OK`). But the part was held at 20.2 s with `end=0`, and it never reached its end.
  - In the readout's own test, two steps taken while playing, from moment 6 back to 2 and forward to 6, play on to the
    end (`end=1`).
  - The run's exact reading, `ord=6 t=20.x play=0 seeks=2 lands=5.x,20.x visited=1-2-3-5-6-2-6 cont=OK end=0`, is
    reproduced only by two steps taken after the part had ended (`cp2a1-proof-monitor.test.ts`, "late touches").
  - In Arabic every Maestro command took about twice as long (the steps flow took 61 s against 27 s on the small
    iPhone), so the first touch arrived after 22.5 s.
  - Not a product defect. The product is unchanged.
- **iPhone 17 ar, C-SEEK-HELD: the Pause came late.** It was meant for moment 5 and fell in moment 6
  (`visited=1-2-3-5-6-3-6`), so `-5-3-6` was not met. Both held steps landed inside ±0.3 s and stayed. Not a product
  defect.

**Corrected for round 3 (harness only; the tolerances, the visited orders and every acceptance criterion unchanged):**
- The readout records the player's state at each touch (`at=`).
- C-SEEK-PLAYING judges its precondition from `at=`. A touch delivered too late is NOT TESTED, never PASS (§21.7).
- C-SEEK-HELD no longer depends on when the Pause falls. It is held part-way, then a step is made into moment 5, then the
  same step back and forward, each touch asserted held (§21.7).
- Maestro's command timing is kept for each timed flow.
- C-SEEK-BEFORE-PLAY, C-TIMELINE, C-PLAY-THROUGH and the J cases are unchanged.
- No product code changed. The World gate's impact plan classifies every file changed in round 3 as unable to reach
  it (`NOT_AFFECTED`). Its PR-wide decision is still `RUN`: no earlier head passed every cell with equivalent inputs.

**Round 3 — on `5858171f` (the round-2 correction `bf49e7f0` plus the round-2 record), read once on 2026-11-28:**
- API CI 46059753710 and Mobile CI 46059753690: PASS.
- iOS Replay gate 46059753878: red in all three cells. No case FAILED.

| Case | iPhone 17 en | small iPhone | iPhone 17 ar |
|---|---|---|---|
| J-SAVED-LINE, J-OPEN-ACTION, J-OPENS-SAVED | PASS | PASS | NOT TESTED |
| C-TIMELINE, C-PLAY-THROUGH | PASS | PASS | NOT TESTED |
| C-SEEK-PLAYING (`at=p…` both touches) | PASS (`lands=5.8,20.4`) | PASS (`lands=5.8,20.4`) | NOT TESTED |
| C-SEEK-HELD | PASS (`h8.7,h13.6,h11.1`) | PASS (`h5.1,h13.4,h11.2`) | NOT TESTED |
| C-SEEK-BEFORE-PLAY | PASS (`lands=11.1`) | PASS (`lands=11.2`) | NOT TESTED |
| IOS-NATIVE-AUDIO | NOT TESTED (by construction) | NOT TESTED (by construction) | NOT TESTED |

  - **en and small iPhone: a harness defect of round 2.** Every testable case passed, and the cell was still red:
    `validate_results` passed the case set to awk as one `-v` value with line breaks, and the runner's BSD awk refuses a
    newline in a `-v` value (`awk: newline in string`). GNU awk accepts it, so the round-2 regression proof did not see
    it. Corrected locally in `556b4110` (harness only, not pushed): the case names, which hold no space, are passed
    space-separated. The regression proof now runs behind an awk shim that refuses a newline in a `-v` value as BSD awk
    does; with the old code it fails exactly as the runner did, with the fix it passes (contract 7 / 7).
  - **ar: infrastructure.** `actions/setup-java` could not download Temurin 17.0.21 (`HTTP 403` from the release host).
    Nothing ran; every case is NOT TESTED, never PASS.
- iOS World gate 46059753736: **not** an all-cells PASS. No case FAILED in any cell.
  - iPhone 17 ar: SUCCESS, 31 / 31 PASS (X-PAN-AFTER-PINCH, which failed in round 2, passed).
  - iPhone 17 en: 14 PASS and the native XCUITest checks PASS; U-TAP and U-LAND NOT TESTED, as the step that opens the
    Public field timed out (`maestro u-allow (link.yaml) exit 124`).
  - Small iPhone: 9 PASS, 7 NOT TESTED (S-FAR-TAP, S-TAP, S-EXPANDED, S-SOURCES, S-CONV-ENTRY, U-EMPTY, P-LAND). The
    simulator boot exceeded its 300 s bound (`INFRASTRUCTURE: ios-simulator-boot`), six Maestro steps timed out
    (`exit 124`), and the native-gesture step was cancelled by the job's 120-minute limit.
  - COSMOS code is unchanged by this PR, and no cell shows a FAIL: no COSMOS regression is shown. No earlier evidence is
    reused.
- The local harness fix is not pushed while the HONOR session's product findings (§21.10) await the Product Owner's
  decision, so that the gates run once on the next head.

### 21.10 The consolidated HONOR acceptance session (RUN with the Product Owner on 2026-11-28: H-1 PASS; H-2, H-3, H-4 and H-6 FAIL; H-5 measured)

One session on HONOR (Android), on a release build of this PR's head, covering the six points of the PO's direction.
It uses recorded audio and controlled fixtures only: no live call, no paid provider call, no TTS, and no hosted change.
Each check is PASS, FAIL or NOT TESTED, with its evidence. The safety rules of the HONOR proofs apply (every tap guarded,
no Back at a root, no system or app settings changed).

| # | Check | Fixture / method | PASS when |
|---|---|---|---|
| H-1 | Save confirmation, and opening the exact saved Replay | From the S7-04 proof world's conversation: choose a part (first and last message), Save | RS-03 while saving; RS-01 stays when the conversation moves on; RS-02 opens the player on that Replay, the same moments as chosen |
| H-2 | Continuous original audio across message boundaries | A recorded two-recording fixture (text · audio · a two-unit turn · text · another recording), from one Play | Every moment in order to the end with no second touch; the audio heard without a gap at a message boundary, and the cross-recording pause as declared |
| H-3 | Accurate seeking: forward and backward, while playing and while paused, and before the first Play | Steps on the one timeline at stated fractions, including inside long speech | The audio heard, and the line, at the instant stepped to (within the gate's tolerances); a held step stays held; Play continues from it |
| H-4 | Audio / map sync | The same fixture, the COSMOS stage beside the player | The stage draws the instant heard, within RB-1's 300 ms audio allowance; text moments follow the player's paced time |
| H-5 | Replay opening speed | Cold and warm opening of the saved Replay, measured from the action to the first moment shown and to the timeline drawn | Measured and recorded (V-6). No threshold is invented; the PO reads the numbers |
| H-6 | Lane B preparation cost | The stage's preparation with Lane B's fixture attention (no provider call), measured on the device | Measured and recorded (V-6), against the World gate's unchanged COSMOS budgets |

- **iOS native audio stays NOT TESTED** until it is genuinely proven on an iPhone, or separately dispositioned by the
  Product Owner. The iOS Replay gate proves the touch, the timeline and the clock on the simulator, not the sound.
- The session needs the Product Owner's go-ahead and presence on the device. Nothing in it is run before that.

**Run (2026-11-28, "PO AUTHORIZATION — HONOR ACCEPTANCE & LIMITED iOS EXCEPTION"):**
- **Setup:** HONOR ALI-NX1, a release build of `5858171f` under the separate package `com.qandeel.mobile.s807cp2a1h`
  (APK sha256 `99571d82…`), beside the Product app, which was not touched.
  - Two generated recordings (tones and a one-second tick; no voice) served from the computer over `adb reverse` only.
  - The synthetic transient server, with its 2 s preparation.
  - No call, no provider, no TTS, no hosted change, no setting changed. The Product Owner listened and watched.
  - Evidence and the driver are kept outside the repository (`QANDEEL_REPORTS/S8B-07/CP2-A.1/honor/`).

| # | Result | Evidence |
|---|---|---|
| H-1 | **PASS** | First and last message chosen, Save. RS-01 stayed, and RS-02 opened the player (COSMOS stage, timeline, 1 of 6). RS-03 while saving was NOT OBSERVED: the save finished before the ~1 s screen read. |
| H-2 | **FAIL** | One Play ran every moment in order to the end with no second touch (`visited=1-2-3-5-6 cont=OK seeks=0 end=1`), and the audio was heard. Two product findings: **F-1**, **F-2** below. |
| H-3 | **FAIL** | The steps landed and held as the readout shows: while playing 5.8 / 20.8 s, held 13.8 / 11.5 / 18.5 s (stays held, then Play goes on to the end), before Play 11.5 s. Product owner: "the line and the pointer move and there is no sound; after a while the sound appears" (**F-3**). A first attempt while playing is NOT TESTED: the driver's touches arrived after the end. |
| H-4 | **FAIL** | The Product Owner: light pulses on the map, and "the whole screen, even the text, trembles and moves"; seen with and without Lane B (**F-4**). The 300 ms sync was not separately judged. |
| H-5 | Measured | From the open action to the Replay ready and the timeline drawn: 108 – 128 ms cold, 110 ms warm (synthetic world, loopback, no network). From Play to the first sound: 6.4 s (3.9 s of the first, written message and 2.5 s of preparation). |
| H-6 | **FAIL** | The COSMOS stage layer (its SurfaceView), three playthroughs each. Lane B: 53.9 / 55.5 / 55.5 fps, p95 33.3 ms, 3 – 7 stalls over 50 ms, **one freeze over 100 ms in every run** (116 – 183 ms, at the end of the part). Without Lane B: 55.2 – 58.1 fps, 2 – 8 stalls, no freeze. Written-only playback: 59.6 fps, p95 16.7 ms, no stall. Against the unchanged budget (no stall over 50 ms, no freeze over 100 ms), Lane B adds one freeze per playthrough, and audio playback adds 2 – 8 stalls of 50 – 83 ms. The first runs read the app's UI layer and used screen dumps while measuring; they are superseded and kept. |

**Findings (product; none corrected yet):**
- **F-1 — 2.5 s of silence before the first recording.** `replay-audio-clock.ts` `run()` asks for the set only when the
  clock reaches the first audio moment ("Nothing held yet: the set is asked for"). The line holds at 4.1 s for
  2.5 – 2.7 s in every run (the server's 2 s preparation and the 1 s status poll), and again on the first Play after a
  step before Play (2.48 s). The Product Owner: "long and very noticeable".
- **F-2 — three lines where R-3 asks for one.** The S7-04 moment spine (`qandeel-replay-spine`, with Play), CP2-A.1's
  timeline (`qandeel-replay-audio-timeline-line`) and a per-moment audio line in the card (`qandeel-replay-audio-line-N`,
  RA-14) are all shown. The Product Owner: "two players, one for the whole Replay and one for each message — this is
  an error".
- **F-3 — after a step, the line moves before the sound.** Each step makes a new player, which reads the recording
  again (a full GET, then a Range request). The line moves on the clock meanwhile. The audible delay was not measured
  instrumentally; the Product Owner heard it.
- **F-4 — the layout moves while the first recording prepares.** Raw frames 1.3 s apart: the top bar never moves; the
  lines and the card move ±3 px and the map ±2 px in alternate frames; the map frame changes between 1557 and 1560 px;
  RA-11 ("Preparing the audio…") is inserted and then removed, moving the card by a line. The pulses the Product Owner
  saw are not attributed yet. A map frame that changes height re-fits the stage, which is the leading hypothesis.
- **Not a COSMOS regression:** the written-only playback draws at 59.6 fps without a stall, the COSMOS code is
  unchanged, and the World gate shows no FAIL.

**Not done:** the native audio on iOS stays NOT TESTED (the PO's limited exception). The proof package stays
installed on the device until the Product Owner decides. Nothing is corrected, pushed or merged before the Product
Owner's decision on F-1 – F-4 and H-6.

### 21.11 The correction round (DELIVERED for the consolidated HONOR re-acceptance, 2026-11-28; NOT MERGED)

**Authority:** the Product Owner's "PO AUTHORIZATION — CP2-A.1 PRODUCT CORRECTION" and "PO DIRECTION — REPLAY UI FINAL
CORRECTION" (2026-11-28). One round, in this PR, with one push. No new task, PR, semantic or TTS work, paid call, hosted
change or merge, and CP2-A.2 is not started.

**F-1 — the audio is prepared while the text before it is read.**
- **Cause (§21.10):** the clock held the engine paused while a text moment was paced, so `prepare()` (which needs the
  engine's PLAY intent) did nothing at a text → audio boundary, and the set was asked for only on reaching the first
  audio moment.
- **Correction:**
  - the player's paced branch now calls the clock's `warm(ordinal)`;
  - with no set held, the clock asks for one ahead (`preload`);
  - with a set held, it prepares the next audio moment's run at its start (`prepareAt`).
- **Limits:**
  - a warm-up never plays and is silent on failure;
  - it uses the same bounded request, the same set and the same one player (CA-07B-2);
  - no audio is made for a written moment, and no designed pause is shortened.
- **Kept:** the set is still not asked for when the Replay opens (privacy, resources and fast opening, as before). A first
  Play directly on an audio moment, for example after a step before Play, still waits for the set's preparation, and
  RA-11 is shown after its first second.

**F-2 — one timeline.**
- **Removed from the Replay:**
  - the S7-04 Temporal Spine: `ReplaySpine.tsx` is deleted, with its Aperture "Parting" (the oversized eye-shaped
    indicator);
  - the per-moment audio line (RA-14);
  - the old part line in `ReplayAudioViews.tsx`.
- **Added:** the player draws ONE timeline, `replay-player/ReplayTimelineBar.tsx`:
  - P2's own Play / Pause at the reader's start;
  - a track with a clear beginning and end, 8 pt in from each edge;
  - the elapsed part in the primary ink, and the rest in the tertiary ink at P2's spine opacity;
  - a compact 12 pt thumb on the track's axis (16 pt while dragged);
  - P2's rest notches at each later moment's start;
  - "elapsed / total" in a fixed-width box of tabular digits;
  - right to left in Arabic, left to right in English.
- **Interaction:**
  - a tap or a drag seeks, before the first Play, while playing and while paused;
  - assistive technology gets an adjustable control with increment / decrement steps.
- **Timing:** its length and place are the presentation clock's (`replayPresentationClock`, `replayTimelinePosition`,
  `replayTimelineTarget`), and its seek is the player's `seekTo`: the same one timing authority.

**F-3 — no player rebuilt, and nothing ahead of the sound.**
- **Seek and resume in place:** a seek or a resume inside the recording already playing now moves that same player.
  There is no new player and no new download. The engine option is `inPlace`, for the Replay only.
- **When the old path is kept:** only while no hand-over can follow, that is, while the held set stays readable past
  the run's end plus the 10 s margin. Otherwise the old path stays: a new player at the place, under CA-07B-2 and
  HC-1(b′).
- **PLAYING only from the player:** the engine reports PLAYING only once the player itself says it plays. Until then
  the line and the stage wait at the place chosen.
- **What the device must measure:** a resume in place can sound up to about 43 ms off the reported place (HC-1(b′)'s
  measured offset), well inside the 300 ms allowance. The device session measures it.

**F-4 — a stable layout.**
- **Fixes:**
  - the moment's reading has a FIXED room: one message card of three body lines at the reader's text size, never more
    than the band's T-11 cap, scrolling inside it when longer;
  - RA-11, RA-12 with «Try again», and the ended row stand in the timeline's ONE status line, whose height is always
    held;
  - the time box has a fixed width.
- **Result:** no message, preparation, status or seek changes the chrome band, so none changes the COSMOS frame or
  re-fits its camera.
- **Root cause of the pulses:** **not claimed**. The device session compares the stage's frame height and the pulses
  with the resize removed. The frozen COSMOS engine is not changed.

**UI final correction.**
- **§2, less text on the playing Replay:**
  - removed: the pace paragraph (S7-04 `pacing`, RA-01 / RA-02), the position line, and the temporal and spatial
    orientation sentences;
  - no replacement paragraph and no new copy;
  - kept: the S7-03 composite without player controls is unchanged.
- **§3, no proof readout on the screen:**
  - the iOS gate's proof root draws its readout as an absolute overlay, so the layout under it is the production one;
  - the HONOR build draws none; its readout is logged.
- **§4, one top row:**
  - the way back;
  - then, at the far side, the private lifecycle's sentence and its acts in the quieter metadata type, each keeping its
    44 pt target;
  - the title when there are none, and otherwise a 1-point header for assistive technology (S7-05 D2).
- **§5 – §6:** as in F-4; the COSMOS engine, its budgets and the opening path are unchanged.

**Previously approved decisions, reconciled (nothing silently dropped):**
- **The S7-04 Temporal Spine** (P2 + Aperture C, Product Owner, 2026-10-20) is **superseded** by the Product Owner's
  direction of 2026-11-28. Its P2 notches are kept as the moment marks, and the moment order stays on the one line.
- **RA-14** (the per-moment line) is retired from the Replay.
- **RA-01 / RA-02 and S7-04 `pacing`** stay APPROVED and verbatim, and are now the timeline's accessibility hint.
  **For the PO:** sighted readers no longer see a declaration of the reading pace. RA-04 / RA-05 are still shown where a
  pause is shortened or a recording is crossed.
- **S7-03's position sentence** moves into the timeline's accessibility value.
- **S7-05 D2** (one name): the title is kept as the passage's header.
- **No Copy Gate is needed:** no new word (one list separator, punctuation, in `replay-player/copy.ts`).

**H-6 — the device diagnosis, not a code change.**
- **What was tried:** the leading hypothesis, Lane B's variants prepared on the frame they are first drawn, was tested
  against the synthetic answer. The state at the part's end is empty, so the end frame draws Lane A's stage, already
  prepared, and prepares nothing.
- **Outcome:** a pre-preparation of the closing display was written, found not to address the freeze, and **reverted**.
- **For the session:** the HONOR proof root logs every JS frame gap over 50 ms, with its time and the readout (`G`
  lines), beside SurfaceFlinger's frames.
- **Second candidate:** the end of the part changed the status line before F-4, which resized the map. The re-run
  separates the two.
- **Kept:** no budget, threshold or quality is changed.

**Tests (local):**
- Mobile Jest: 4085 of 4085 tests in 327 suites. One earlier full run failed 8 tests in `replay-player.test.tsx` under
  load, which pass alone. That file's timeout was raised from 30 s to 60 s.
- `tsc` is clean. ESLint shows two pre-existing warnings.
- **New tests:**
  - **F-1:** the next recording is prepared while text is read, with no wait at the boundary, the designed pause kept,
    and no audio for the text;
  - **F-3:**
    - seek forward and back while playing, and seek then Play while paused, on the same player with no new set;
    - the line stays at the place while the player prepares;
    - shown to fail with `inPlace` and `warm` reverted in place;
  - **F-4:** the same reading room and status line for every moment;
  - **the timeline bar:**
    - one line, a compact centred thumb, notches, no Live;
    - tap forward and back before Play in Arabic and English;
    - drag, cancelled and completed;
    - a fixed time box;
    - no omission dots.
- **Contracts re-anchored, each citing the Product Owner's direction:**
  - `tests/s7-04-replay-player-navigation-contract.test.mjs`: the Spine's detectors are carried to the one timeline,
    with new plants;
  - `tests/s8b-07-cp2a1-continuous-replay-contract.test.mjs`: the timeline is drawn by the player, plus the F-1 / F-3
    pins;
  - `tests/s8b-07-cp1b-mobile-playback-contract.test.mjs` passes unchanged: the player names no audio, and the plan type
    is `ReplayPresentationPlan`.
- **The iOS Replay gate's harness:** the new line id, and the 8 pt inset.

**Next:**
- one push (with `556b4110` and `107ed65e`) and impact-based CI;
- then the consolidated HONOR session on the corrected build, in one sitting:
  - H-2, H-3, H-4 and H-6 again;
  - A/V sync measured against 300 ms;
  - the pulse / resize check;
  - the Arabic and English screenshots;
  - the before / after comparison with `run/h2-hold.png`;
- H-1 and H-5 are kept;
- iOS native audio stays NOT TESTED;
- merge only on «ادمج».

### 21.12 The consolidated HONOR re-acceptance (RUN with the Product Owner on 2026-11-28: ACCEPTED; H-6 end hold recorded; NOT MERGED)

Under "PO DIRECTION — CP2-A.1 CONSOLIDATED RE-ACCEPTANCE" (2026-11-28): the automated measurements first, then one
listening and visual pass with the Product Owner. The evidence (APK, logcat, platform audio-player events, frame
intervals, screenshots, sheets) is kept outside the repository in `QANDEEL_REPORTS/S8B-07/CP2-A.1/honor/`
(`run/results-reacceptance.tsv`, `run/measure-*.txt`, `sheets/`). Nothing was written to the device beyond the proof
package, and no paid call was made.

**A product defect found by the re-acceptance, fixed before the PO's pass (`5417d12f`):**
- Held while moment 5 was read, after F-1 had made run 1 ready, a step into moment 3 drew run 1's start (18.1 s instead of
  11.3 s), and Play would have started there.
  - Cause: the clock's `warmFrom` survived the step, so the next engine change prepared run 1 at 0 over the place.
  - Fix: `seekTo` clears it.
  - Proof: a Jest test reproduces it (17 500 against 10 500) and fails without the fix; on the device the step now lands
    at 11.5 s, and Play plays from there.
- **Validation only:** the iOS gate's and the HONOR build's `ReplayPlayer` were given the player's own controller, so the
  proof readout no longer counted the timeline's steps. They are given the monitor's controller.
- The device build: `com.qandeel.mobile.s807cp2a1h` from `5417d12f`, sha256 `d8133d78…`.

**Measured on HONOR (the speaker), the corrected build:**

| Check | Result |
|---|---|
| H-2 one Play | continuous to the end, no second touch (3 runs + the long scene) |
| Text → audio boundary | the clock waits until the player plays. The AudioTrack starts 0.05–0.2 s after the text's end, and the clock's line reaches the file's start 0.18–0.26 s after it. Round 1 held 2.5 s here |
| Step while playing, same recording | the same player (ExoPlayer's own Range GET, its AudioTrack re-made 45–54 ms after the flush). Sound returns ≈ 0.05 s after the touch, and the line waits at the landing |
| Step while playing, across recordings | a new player; its AudioTrack starts 0.13–0.16 s after the touch |
| Steps while held | land where touched (13.9 / 11.5 / 18.5 s). Play continues from there; the AudioTrack starts ≤ 0.15 s after Play |
| Step before the first Play | the set is asked for at Play, by design. The first AudioTrack starts 2.26 s after Play, the line moves 2.45–2.72 s after it, and RA-11 is shown. The fixture's 2 s preparation stands for the server's |
| Audio / clock / stage | the clock runs at the player's rate (slope 0.99–1.01) and is never ahead of the AudioTrack. The stage is 300 ms behind the clock (FC-0). Against the heard sound it trails ≈ 0.21 s steady and ≈ 0.1 s just after a start, never early. The acoustic side is RB-1's HONOR calibration, not re-measured here |
| F-4 viewport | the COSMOS frame is `[0,0][1200,1937]` in every dump: short and long, Arabic and English, before Play, playing, paused, held, preparing and ended. The reading band and the transport are constant. The top row is 286 px in Arabic and 332 px in English ("Private copy saved" takes its own line), constant within a language. Round 1 moved 1557 ↔ 1560 px |
| Long message | the fixed reading room shows the long fifth message's first three lines; the rest is cut, with a fourth line partly visible. The PO found it clear and readable; recorded for the PO |
| H-6 stage frames | 58 fps and p95 16.7 ms in all 4 runs (round 1: p95 33.3). Stalls over 50 ms: 1–3 (round 1: 2–8). **One hold per run at the part's end, in both lanes: 266–300 ms.** Raw frame times show 120 Hz frames up to the end, then none for 308 ms, then one last frame. The stage holds at `end − 300 ms` (the AUDIO lag) and moves to END at once (`replayStageTime`). This is RB-1's open end-of-Replay policy (E-0 – E-2s), which awaits the PO. Not changed |
| H-5 opening | open → ready, timeline drawn: cold 87–105 ms, warm 47 ms |

**The Product Owner's listening and visual pass (L-1 – L-5, Arabic):**
- The PO judged every item acceptable: no trembling at all, continuity right, one line, the sound returns at once, 2.3 s
  before the first audio after a step is acceptable, and the long message is clear and readable.
- The PO's words: "كل حاجة دلوقتي مظبوطة".
- In L-2 the driver's first attempt mirrored its touches on the Arabic line (it was given the English direction). Every
  touch landed where it was made; L-2 was re-run with the Arabic direction.
- The Arabic and English screenshots, and the before / after sheet against round 1's `h2-hold.png`, are in `sheets/`.

**CI on `385c1b36`, read once:**

| Run | Result |
|---|---|
| API 46125435805 | SUCCESS |
| Mobile 46125435776 | SUCCESS |
| iOS Replay gate 46125435882 | red. In all three cells J-SAVED-LINE, J-OPEN-ACTION and J-OPENS-SAVED PASS; every continuous case is NOT TESTED, IOS-NATIVE-AUDIO NOT TESTED by construction |
| iOS World gate 46125435768 | still running when read |

- The Replay gate's cause is a **harness defect** of `385c1b36`:
  - the proof readout was moved to an overlay beside the player;
  - the player's root is `accessibilityViewIsModal`, so iOS hides the overlay from the accessibility tree that Maestro
    reads;
  - `wait-readout.yaml` timed out at the precondition.
- No product defect. Not changed: the PO has not decided it.

**Next:**
- the PO's decision on:
  - pushing `5417d12f` and this record;
  - the gate harness fix (the readout back inside the player's modal tree);
  - the end-of-Replay hold;
- CP2-A.1 stays open;
- merge only on «ادمج».

### 21.13 Final closure validation (2026-11-28: the evidence complete; the H-6 finding disposed as `QAN-BL-MOB-06`; MERGED as `3a6384b7` with PO-approved exceptions)

**Authority:** the Product Owner's "PO AUTHORIZATION — CP2-A.1 FINAL CLOSURE VALIDATION" (2026-11-28). It asks for the
final evidence from the measurements already taken (§21.12), the iOS Replay gate's readout fix, one consolidated push and
the CI on its head. It allows no UI change, no new device session, no paid call, no deployment and no migration.

**What this change carries (one consolidated push, the history kept):**
- `5417d12f`: the held-step fix, with its regression test and negative proof (§21.12);
- `556f26b3`: the re-acceptance record (§21.12);
- `da2f31d1`: the iOS Replay gate's readout fix, **validation only** (below);
- this documentation commit.
- No product file changes after `5417d12f`. No genuine defect was shown that would justify one.

**The accepted experience, preserved.** The Product Owner accepted it on HONOR on 2026-11-28, and nothing in this change
touches it:
- the one timeline;
- the redundant controls and paragraphs removed;
- the compact controls;
- the stable COSMOS viewport;
- continuity and seeking;
- no trembling and no pulses;
- the ≈ 2.3 s preparation before the first audio after a step made before Play.

**Two corrections to §21.12 (§21.12 is kept as written):**
- **The long message is a PO-verified PASS.**
  - §21.12 says the long fifth message's "rest is cut". That was wrong: the fixed reading room scrolls inside itself.
  - The Product Owner scrolled inside the fixed card on HONOR and confirmed that the entire long message is readable.
  - Kept: the card's fixed dimensions, its internal scrolling, and the stable COSMOS viewport.
- **The end-of-part hold is §19.2's closing display, accepted as intentional.**
  - §21.12 calls the ≈ 0.3 s hold at the part's end "RB-1's open end-of-Replay policy". It is the closing-display policy of
    §19.2. The stage reaches END only after a wall-clock delay of 300 ms (`REPLAY_STAGE_AUDIO_LAG_MS`, FC-0) from the
    audio clock's end report, and that delay never advances the stage.
  - The raw stage frames match it, and nothing else. Frames run at 60 – 120 Hz to the part's end, then there is one interval
    of 266.4 – 299.7 ms (one per run, at the last frame), then the END frame. It is not an additional rendering freeze.
  - The Product Owner accepted it as intentional. RB-1's end design is not reopened.
  - §21.12's H-6 stall counts (1 – 3) include this one interval. Without it they are 0 – 2 (below).

**Carried into CP2-A.2 (the Product Owner's requirement, not implemented here):** the closing display. Final knowledge is
never displayed before its legitimate presentation instant.

**The final technical evidence** (HONOR, the speaker, build `5417d12f`, sha256 `d8133d78…`; the measurements of §21.12; the
budgets unchanged):

| Check | Result | What it rests on |
|---|---|---|
| H-2 one Play | **PASS** | measured: one Play, every moment in order, no second touch. The AudioTrack starts 0.05 – 0.2 s after the text's end; the clock's line reaches the file's start 0.18 – 0.26 s after the AudioTrack starts. The PO's listening pass |
| H-3 seeking | **PASS** | measured. Playing, same recording: the same player, sound ≈ 0.05 s after the touch. Playing, across recordings: the AudioTrack 0.13 – 0.16 s after the touch. Held: lands where touched (13.9 / 11.5 / 18.5 s), Play to the AudioTrack ≤ 0.15 s. Before the first Play: the AudioTrack 2.26 s after Play, the clock moving 2.45 – 2.72 s after it (the fixture's 2 s preparation stands for the server's; RA-11 shown). The PO's listening pass |
| H-4 audio / clock | **PASS, measured on the player** | the clock runs at the player's rate (slope 0.99 – 1.01 in every stretch) and is never ahead of the AudioTrack |
| H-4 stage / heard sound | **ESTIMATE, not a direct measurement** | the stage trails the clock by 300 ms (FC-0). Against the heard sound that is ≈ 0.21 s steady and ≈ 0.1 s just after a start, never early, computed from RB-1's earlier HONOR microphone calibration (the reported place leads the heard sound by ≈ 90 ms steady, ≤ 200 ms after a restart). **No new acoustic measurement was made in CP2-A.1.** The PO saw no trembling and judged the sync right; that is the user-experience acceptance, not an acoustic proof |
| F-4 viewport | **PASS** | the COSMOS frame is `[0,0][1200,1937]` in every dump: short and long, Arabic and English, every state. The reading band `[52,2009][1148,2620]` and the transport `[52,2009][1148,2210]` are constant. The top row is 286 px Arabic / 332 px English, constant within a language |
| Long message | **PASS (PO-verified)** | internal scroll inside the fixed card (above) |
| H-5 opening | measured | open → ready with the timeline drawn: cold 87 – 105 ms, warm 47 ms |
| H-6 rate | measured | the stage layer (its SurfaceView): 58.0 – 58.4 fps, p95 16.7 ms in all four runs (round 1: p95 33.3 ms) |
| H-6 freezes over 100 ms | **MET** outside the closing allowance | 0 in every run. The only interval over 100 ms is §19.2's closing display, one per run, 266.4 – 299.7 ms |
| H-6 stalls over 50 ms | **NOT MET** | see the finding below |

**The remaining technical finding — H-6 stalls over 50 ms (NOT MET; disposed by the Product Owner on 2026-11-28 as a bounded exception, `QAN-BL-MOB-06`):**
- The budget is "no stall over 50 ms, no freeze over 100 ms" (§21.10). It is unchanged.
- Stalls over 50 ms on the stage layer, outside the closing allowance (times from the first sampled frame):

  | Run | Stalls |
  |---|---|
  | without Lane B, 1 | 99.9 ms at 2.03 s; 66.6 ms at 3.83 s |
  | without Lane B, 2 | 66.6 ms at 2.10 s; 66.6 ms at 12.06 s |
  | Lane B, 1 | 66.6 ms at 16.52 s |
  | Lane B, 2 | none |

- It predates the correction round. Round 1 had 2 – 8 stalls during audio playback (50 – 83 ms), and written-only playback
  had none (§21.10). The correction round reduced them, but did not remove them.
- The cause is **not established**. The stalls near 2.0 – 2.1 s and 3.8 s fall close to the audio player's creation and
  start. That is a coincidence in time, not a proof.
- The Product Owner saw no trembling. That acceptance is recorded as the user-experience result, and it is **not** a PASS
  of this budget.
- **The Product Owner's disposition ("PO DISPOSITION — H-6 RESIDUAL PERFORMANCE FINDING", 2026-11-28):**
  - accepted as a bounded, documented exception for CP2-A.1's closure;
  - the basis: the physical HONOR acceptance, the stable viewport, no trembling seen, 58 – 58.4 fps, p95 16.7 ms, zero
    unintended freezes over 100 ms, and only 0 – 2 stalls of 66.6 – 99.9 ms per playthrough;
  - not an infrastructure failure, and the budget is **not** met. The cause stays unestablished;
  - admitted as `QAN-BL-MOB-06` (`DEFERRED — OWNED` by S8B-07), to be investigated before production release;
  - the thresholds are preserved and not weakened. The 300 ms closing display stays accepted and unchanged;
  - it blocks neither CP2-A.1's closure nor CP2-A.2. No product correction, HONOR session or CI cycle follows from it.
- The app's UI layer is not the stage. It redraws only when something changes (the timeline's 100 ms line), so its counts
  (24 – 25 fps) are not frame drops. It is not a finding.

**The before / after visuals:** `QANDEEL_REPORTS/S8B-07/CP2-A.1/honor/sheets/`:
- `1-before-after.png`: round 1 against the corrected build, in Arabic and English;
- `2-states-ar.png` and `2-states-en.png`: before Play, text, audio, paused, moment 5, preparing, ended;
- `3-short-long.png`: the short and long message, in Arabic and English;
- `v-*.png`: every original.

**The iOS Replay gate's readout (`da2f31d1`, validation only, under the PO's §5):**
- On `385c1b36` the proof readout was drawn beside `ReplayPlayer`. The player's root is `accessibilityViewIsModal`, so iOS
  hid the readout from the tree that Maestro reads. Every continuous case was NOT TESTED.
- The proof root (`integration/__validation__/S807Cp2a1ProofRoot.tsx`) now lays the same readout over the timeline's held
  status line, inside the player. It is absolutely placed and touch-transparent, so it takes no room and moves nothing.
- Scope:
  - the Product route does not reach the proof root;
  - the HONOR build has its own root, which logs the readout and draws nothing;
  - no visible diagnostics in production or in the HONOR build.
- No case, tolerance, acceptance condition or negative proof of the gate changes.
- Proof: `s807cp2a1-proof-readout.test.tsx`. It asserts the readout sits under the player and under the timeline's status
  line, absolutely placed, with `pointerEvents` none. It FAILS with `385c1b36`'s root restored in place.
- Local checks:
  - tsc clean; ESLint 0 issues;
  - Jest over `integration`, `replay-player`, `original-audio` and `replay-cosmos`: 77 suites, 763 / 763;
  - the root contracts: CP2-A.1 8 / 8, S7-04 66 / 66, CP1-B (mobile) 11 / 11.

**The limited iOS exception (2026-11-27), unchanged:**
- The native audio on iOS is **NOT TESTED**. The gate's player is synthetic.
- Infra and harness limits may be dispositioned. NOT TESTED is never PASS.
- There is no exception for a product defect.

**The iOS World gate on `385c1b36` (46125435768), read once and classified.** The impact plan is RUN FULL, because the
Replay player is a protected surface.

| Cell | Result | Classification |
|---|---|---|
| iPhone 17 en | cancelled: the job reached its 2 h limit (annotation: macOS arm64 capacity); no case log | infra; NOT TESTED |
| iPhone 17 ar | one FAIL, `X:testLayoutAtTheReadersTextSize`: "qandeel-shared-band did not appear within 60 s", with the Shared World's title and Overview on screen; every other row PASS (30) | **cause not established (UNRESOLVED, intermittent); not shown to be a product defect.** The failure screenshot (`layout-gate-shared`) shows the Shared World list with the labelled fixture world listed: XCUITest synthesized its tap on that row (`qandeel-shared-world-54010001-…`, at 140.36 s, 4.4 s after the app returned to the foreground from the seed link), and the list stayed for the 60 s wait. In the same run the same tap on the same row opened the world in three other tests, all PASS. No file under `cosmos/` or `shared-world/` changed against `main`. The changed Replay files are in the app's module graph through the `integration` barrel, but none is mounted on the Shared World screen: `ReplayPlayer` is mounted only in the Personal world (`DepthComposition.tsx`) and draws nothing without an open Replay. The same test PASSED on the same head on the small iPhone (its Shared band measured), and in Arabic on `5858171f` (31 / 31); this failure text appears in no earlier World gate run of this PR or of INTEL-LIVE-01 / `main` read here |
| small iPhone | X-PAN-ZOOMED FAIL (expected 0, −60; median 0, −34; worst pair 26 pt) | **pre-existing, not caused by this PR; equivalence of other evidence NOT established.** The same assertion failed the same way (0, −35) on `8b2e171d`, `ecf5ea08` and `78be6ebe`, before RB-2 (CI-SPEED-01), and passed at 0, −44 on `eda0482f` of this PR: a borderline measurement. No COSMOS file changed. The native `testPersonalPinchStepsInAndThePanStillMovesTheWorld` and X-PAN-AFTER-PINCH passed in the same cell; they show the pan works, not the exact 60 pt displacement. COSMOS is not reopened |

- Evidence reused under the impact rule: round 3 on `5858171f`. Arabic 31 / 31; English 2 NOT TESTED; the small iPhone 7
  NOT TESTED; 0 FAIL.
- The gate is rerun on the consolidated head as part of its CI, not for these infra results alone. Its result is read
  once and reported to the Product Owner.

**Kept:**
- `QAN-BL-INTEL-07` (INTEL-SEMANTIC-REVIEW-01) and `QAN-BL-VOICE-10` stay mandatory release blockers. Neither blocks Replay.
- HONOR-CORR-01 stays suspended.
- `QAN-BL-INTEL-06` stays `VALIDATION — OPEN`.
- The HONOR proof app stays installed until CP2-A.1 is formally closed.
- No migration; the next one is still `0206`.

**State (at the push of `07c32aa8`; kept as written):**
- CP2-A.1 is **DELIVERED, its final validation done, and READY FOR THE PO'S MERGE DECISION**. It is not merged.
- It is not called CLOSED here. The H-6 stall finding is disposed (`QAN-BL-MOB-06`). The CI on the consolidated head
  (`07c32aa8`) is read once after the push and classified under the Product Owner's exception policy of 2026-11-28.
- CP2-A.2 does not start before CP2-A.1 is formally closed.
- Merge only on «ادمج».

**Merge and closure (2026-11-28) — CP2-A.1 CLOSED / MERGED with PO-approved exceptions:**
- **The merge:** the Product Owner explicitly authorized the merge after the HONOR re-acceptance and an independent CI
  review. PR #418 (accepted head `07c32aa8`) merged as `3a6384b7` on `main` (parents `b842fd0d`, `07c32aa8`). PR #417 is
  carried in it and is merged by the same commit. The merge commit's message is the authoritative final disposition;
  CP2-A.1 is not reopened. No deployment. No migration: the next is still `0206`.
- **The CI on `07c32aa8`, read once.** The PO accepts these as scoped limitations, **not as PASS**:

  | Run | Workflow result | Disposition |
  |---|---|---|
  | API CI 46148649045 | success | PASS |
  | Mobile CI 46148649088 | success | PASS |
  | iOS Replay gate 46148649046 | failure | iPhone 17 ar 8 / 8 and en 8 / 8. The small iPhone is 7 / 8: C-SEEK-PLAYING is NOT TESTED. Its precondition failed on a late Maestro touch: the actual seeks were at 5.7 / 20.2 s, continuity was OK, and `end=1`. This is a scoped exception, not a PASS |
  | iOS World gate 46148649104 | cancelled | iPhone 17 ar and the small iPhone 31 / 31. iPhone 17 en was CANCELLED after the simulator boot bound, with its navigation and native tests incomplete: 11 / 16 Maestro PASS, 5 NOT TESTED. This is a scoped exception, not a PASS |

  - The native iOS audio stays **NOT TESTED**. The iOS exceptions keep their exact scope.
- **H-6:** five residual stalls across four runs, 66.6 – 99.9 ms, 0 – 2 per run, with the cause unknown. They are the
  accepted deferred finding `QAN-BL-MOB-06` (`MEDIUM`, `DEFERRED — OWNED` by S8B-07), to be investigated before
  production release.
  - There is no freeze over 100 ms outside the intentional closing display, and that closing allowance is excluded.
  - The original budgets are unchanged.
- **H-4:** the acoustic stage-to-sound figure is an estimate from RB-1's calibration, not a fresh measurement.
- **The documentation reconciliation:** the local documentation commit `1f746e55` (the H-6 disposition above) was not part
  of the tested head. The PO's "S8B-07 — CP2-A.2 CONTEXT RECOVERY & CONTRACT RECONCILIATION" (2026-11-28) recovers it onto
  `main`, unchanged in substance, together with this merge status. It is documentation only: no product code, and no CI
  cycle of its own.
- **Preserved, and protected for CP2-A.2:** the accepted HONOR experience:
  - the one unified timeline;
  - continuous playback and precise seeking;
  - the fixed reading room with internal scrolling;
  - the stable COSMOS viewport;
  - the compact UI.

  RB-1's presentation clock stays the only timing authority, and §19.2's closing display is unchanged.
- **Kept:**
  - `QAN-BL-INTEL-07` (INTEL-SEMANTIC-REVIEW-01) stays CRITICAL and a mandatory production release blocker.
  - `QAN-BL-VOICE-10` stays a TTS release-readiness blocker.
  - Neither of them blocks Replay development.
  - HONOR-CORR-01 stays suspended.
  - `QAN-BL-INTEL-06` stays `VALIDATION — OPEN`.
  - `QAN-BL-VIS-02` stays `OPEN — UNASSIGNED`. Its close condition is the exported video.
  - The existing semantic and TTS release blockers remain.
  - The HONOR proof app, `com.qandeel.mobile.s807cp2a1h`, was left installed until the formal closure (above). Removing
    it is a device action that awaits the PO's instruction; it is not done here and its current state is not re-checked.
- **State:** CP2-A.1 is **CLOSED / MERGED**. S8B-07 is not closed. Next is **CP2-A.2, continuous Replay video**:
  - R-4: the original user and QANDEEL audio;
  - R-5: the historical map and audio synchronized in the video;
  - R-6: the production video generation;
  - R-8: COSMOS visual fidelity;
  - the applicable R-7 validation.

  CP2-A.2 carries the closing-display requirement. Its contract reconciliation is delivered for the PO's review, and its
  execution is not authorized. CP2-B, the distribution, follows.

## 22. S8B-07 CP2-A.2 — Continuous Replay Video (contract reviewed by the PO 2026-11-28; CP-α visual decisions made (§22.8); G-text PASS on Android and the moving preview delivered (§22.9); CP-α CLOSED and CP-β AUTHORIZED 2026-11-28; CP-β.1 and CP-β.2 DELIVERED for the PO's review (§22.10); CP-β continued under the PO's Q-1 – Q-5 and CP-β.2 proven on HONOR (§22.11); CP-β.3 DELIVERED (§22.12); CP-β.3 ACCEPTED with binding conditions, the conditions met, and CP-β.4 DELIVERED (§22.13); CP-γ AUTHORIZED 2026-11-29 and its consolidated CI validation DELIVERED, every mandatory gate green (§22.14))

CP2-A.2 covers:
- **R-4:** the original user and QANDEEL audio;
- **R-5 in video:** the historical map and the audio on one decoded timeline;
- **R-6:** the production video generation;
- **R-8:** COSMOS visual fidelity;
- the applicable **R-7** validation.

It is **one task and one PR**, run in three checkpoints:
- **CP-α:** typography and the Visual Gate;
- **CP-β:** the implementation;
- **CP-γ:** HONOR, the iOS simulator and the closure.

The contract reconciliation the PO reviewed is kept outside the repository
(`QANDEEL_REPORTS/S8B-07/CP2-A.2/S8B-07_CP2-A.2_CONTRACT_RECONCILIATION_REPORT_AR.md`). On the PO's direction, CP2-A.1's two
post-merge documentation commits (`7a6595ed`, `887567a3`) are the first two commits of this task's branch, with no CI
cycle of their own. CP2-A.1 stays **CLOSED / MERGED** with its exact exceptions (§21.13).

### 22.1 The Product Owner's direction (2026-11-28, binding)

| Item | The direction, as given | What it binds in CP2-A.2 |
|---|---|---|
| D-1 | Imperative rendering from the same frame facts is **accepted**. | The export renders from `replayFrameFacts`, the facts the in-app element tree draws. Its execution **outside the UI and JS threads must be proven**. There are two separate criteria: **raw-render parity** (the export's raw frame against the production element tree's frame) and **encoded-video fidelity** (the MP4 against the export's raw frames). |
| D-2 / A-2′ | The server mixer direction is **accepted conditionally**. | The video's audio comes from the same server mix plan that already sums USER and QANDEEL. The conditions: preserve the sources' original quality, avoid unnecessary lossy re-encoding, quantify the incremental server cost, and preserve Live Voice isolation. **Upsampling alone is not a quality improvement** (§22.5). |
| D-3 | Preserve every source, ownership, consent, retention and access check. | The private export boundary bypasses no mandatory gate. It is reconciled clause by clause against the existing contracts (§22.4). |
| D-4 | Migration `0206` is **reserved** for the justified export lease. | No migration during CP-α. `0206` is used only if CP-β justifies the lease. |
| D-5 | Safe cancellation when a Live Call starts. | The export stops cleanly, the saved Replay is preserved, and the call is unaffected. |
| D-6 | Android and iOS are both in production scope. | Functional proofs run on the iOS simulator. Every capability not proven there is classified accurately: NOT TESTED is not PASS. |
| D-7 | A capability-based minimum-device gate. | The export is offered by capability (encoder, memory, thermal), not by a model list. |
| D-8 | **150 s** per five-minute video is the maximum acceptance budget. | Aim close to **93 s** (§22.2, V-B) **without reducing quality**. |
| D-9 | Preserve causality and the final knowledge disclosure. | The in-app acoustic compensation (`REPLAY_STAGE_AUDIO_LAG_MS`, FC-0) is distinguished from the decoded video timeline; the file carries no compensation. The closing display's duration goes to the Visual Gate. |
| D-10 | Reconcile each affected WP0 clause. | WP0 v0.3.1's server-load isolation is kept wherever it still applies to audio preparation (§22.5). |
| D-11 | The existing feasibility evidence is **accepted; no repeats**. | §22.2. |
| F2 | The causal forward-frame rule is **confirmed**. | A disclosure is first drawn on frame `causalFrame(t) = ceil(t·fps/1000 − 1e−9)` and never earlier: no frame shows knowledge before it was spoken. |
| Typography | SYSTEM_LIVE_WEIGHTS and the live COSMOS design are preserved. | The bounded **SPIKE-03T** typography correction experiment is authorized (§22.6). Live COSMOS typography is not changed. |
| Visual Gate | Prepare **VG-CP2A** from the production rendering code and the recovered video evidence. | It presents the composition, camera motion, reading areas, ar / en labels, static-scene behaviour and the closing display. No new art direction and no unnecessary camera experiments. |
| Quality / size | "8 Mbps implies approximately 300 MB per five minutes" is not adopted silently. | A bounded quality-versus-size recommendation from the existing evidence (§22.3). Unchanged frames are reused without quality loss. **No duration cap.** |
| Structure | One task, one PR: CP-α / CP-β / CP-γ. | **Only CP-α is authorized; stop for PO review after it.** No paid experiment, production migration, deployment, standalone CI cycle or merge. Existing video proofs, proof applications, worktrees and recoverable implementation artifacts are not deleted. Every release blocker, deferred finding and scoped exception is unchanged. COSMOS, CP2-A.1, INTEL-LIVE-01 and CALL-ATTR-01 are not reopened. |

### 22.2 The completed five-minute feasibility videos (recorded; D-11: not repeated)

Two complete five-minute videos were exported on the physical Android phone (HONOR, the PO's device) during REPLAY-LOCAL-01
and REPLAY-LOCAL-02 (2026-11-22). Both are **completed feasibility proofs** on synthetic content. They are not product code,
and they are not to be repeated. CP2-A.2 reuses their implementation; any replacement needs a specific technical
justification, recorded where it is made.

| | **V-A — without audio** (REPLAY-LOCAL-01, T3) | **V-B — with synthetic audio synchronized with the QANDEEL map** (REPLAY-LOCAL-02, r2-long) |
|---|---|---|
| Artifact | `CP2-A/REPLAY-LOCAL-01/evidence/runs/t3-c3-9000/t3-c3-9000.mp4` | `CP2-A/REPLAY-LOCAL-02/evidence/runs/r2-long/r2-long.mp4`; battery twin `runs/r2-long-battery/r2-long-battery.mp4` |
| SHA-256 | `940d55ddefd984e8d4f7701979ec2aebb77d9f58e4843bcd5de97728a305abcb` | `7799061d925d9349efcf34f967e13d0b26700942c4a6525ddcaff7011160005c`; twin `c0c1ef6d979c58467ba42f905ba58bbf797c22eaecf78a029d61ba13872a10c4` (it decodes to bit-identical audio and video) |
| Size | 31,386,741 B (29.9 MiB) | 36,284,127 B (both files) |
| Container | H.264 High, 720 × 1280, 30 fps, 9,000 frames, 300.000 s; video 836 kb/s; VBR ceiling 8 Mb/s | H.264 Main@4.0 + faststart, 720 × 1280, 30 fps, 9,000 frames; video 869 kb/s; AAC-LC 48 kHz mono 96 kb/s; 300.011 s |
| Content | The COSMOS render path at 30 fps | The production-shaped timeline of the synthetic fixture `replay02-long.json` (300 s, Arabic / RTL, 37 turns, 36 voiced windows, 19 moments), with its camera plan and labels; two synthetic voices mixed |
| Wall time | **99.48 s** on AC (90.5 fps) | **93.04 s** on AC (96.7 fps); **97.19 s** on battery (≈ 0.14 % charge) |
| CPU / memory / thermal | 94.5 CPU-s (≈ 0.95 core); RSS peak 531 MB (after a T0 series in the same process); thermal status 0; CPU ≤ 37.5 °C | 108.9 CPU-s (≈ 1.17 cores; 115.2 on battery); RSS 224 → 394 MB (412 MB on battery); thermal status 0 |
| Fidelity | Phone raw vs PC CanvasKit truth: 47.51 – 54.06 dB (min – mean), SSIM ≥ 0.9987 (97 frames). MP4 vs the R-7 x264 CRF 20 reference: 43.84 – 47.51 dB, SSIM ≥ 0.9796 (all 9,000 frames). Encode loss: 38.95 / 41.35 dB | — (same encoder path) |
| Synchronization | — | A/V worst **32.58 ms** (causal quantization, ≤ 33.33 ms). Edge errors −1.24 … +0.31 ms, flat over 300 s, so no drift. **0 future frames out of 9,000** |
| Camera | — | 27 segments; holds move 0 px; boundary speed ≤ 0.44 px/frame; peak ≤ 58.2 px/frame. Objective PASS; the shot vocabulary awaits VG-CP2A |
| Known limits | Rendering ran on the JS thread | Rendering ran on the JS thread (D-1 now requires execution off the UI and JS threads). The G-text check FAILED 0/6 with the default fonts (§22.6) |
| Measurement sources | `CP2-A/REPLAY-LOCAL-01_ON_DEVICE_SKIA_RENDER_FEASIBILITY.md`; `runs/t3-c3-9000/{analysis,result,frame-ms,truth-vs-pc}.json`, `truth/`, `truth-png/` | `CP2-A/REPLAY-LOCAL-02_CONTRACT_RECONCILIATION_AUDIO_CAMERA_PROOF.md`; `runs/r2-long/{av-check,camera-metrics,frames,plan,result,frame-ms}.json`, `stills/` |

**The implementation to reuse** (all outside this repository, and kept):
- **The native encoder module:** `E:\rl01\apps\mobile\modules\rl01-video-export\`, copied in
  `CP2-A/REPLAY-LOCAL-02/evidence/proof-src/kotlin/`. It contains:
  - `Rl01VideoExportModule.kt`: MediaCodec `c2.qti.avc.encoder`, VBR, GOP 10 s, a shared EGL context and the AAC track;
  - `Faststart.kt`;
  - `AcousticProbe.kt`.
- **The render and timeline harness:** `E:\rl01\apps\mobile\_rl01\` (`renderer.ts`,
  `r2/{scene,camera-plan,labels,render,run}.ts`, `r3/run3.tsx`), copied in `CP2-A/REPLAY-LOCAL-02/evidence/proof-src/`.
- **The checkers:**
  - `REPLAY-LOCAL-02/scripts/{av-check,camera-metrics,gtext-compare,gen-synthetic}.mjs` and `rl02.sh`;
  - `REPLAY-LOCAL-01/scripts/{sync-check,compare-truth,pix}.mjs`.
- **Lessons kept:**
  - AAC priming is read from the encoder, never hard-coded. T4 on battery measured +42.79 ms (FAIL); T4b fixed it to 0.12 – 0.13 ms.
  - The shared element tree's export path costs 32.9 ms/frame (r3-full, ≈ 6 min per 5 min). That is why D-1 renders imperatively.

### 22.3 Video quality and size (the PO's item 5; bounded, from existing evidence only)

The premise "8 Mb/s ≈ 300 MB per five minutes" holds only for a constant 8 Mb/s. The phone's encoder runs **VBR**, and 8 Mb/s is a
ceiling it does not reach on this content.

No new export was made. The existing REPLAY-LOCAL-01 T0 runs encode the same 12.6 s clip at different settings, and each run
kept the phone's own raw frames. They were re-measured on the PC: the RGB PSNR of each MP4 against the phone's raw readback,
at the same frame indices.

| Run (same clip) | Setting | Measured rate | PSNR min / mean (dB) |
|---|---|---|---|
| `t0-c1-tex` | VBR 4 Mb/s | 2,108 kb/s | 37.71 / 40.77 |
| `t0-br8m` | VBR 8 Mb/s | 2,289 kb/s | 40.07 / 41.01 |
| `t0-br12m` | VBR 12 Mb/s | 2,263 kb/s | 40.12 / 41.04 |
| `t0-br16m` | VBR 16 Mb/s | 2,240 kb/s | 40.12 / 41.05 |
| `t0-cbr8m` | CBR 8 Mb/s | 5,716 kb/s | 39.14 / 41.93 |

- **From VBR 8 Mb/s upward, the setting does not bind.** On this motion-dense clip the encoder settles near 2.25 Mb/s, and the
  quality is flat (within 0.05 dB). VBR 4 Mb/s does bind: it loses 2.4 dB at the worst frame. CBR spends 2.5× the bits, and its
  worst frame is worse.
- **Measured five-minute files:** 29.9 MiB (V-A) and 36.3 MB (V-B).
  - If the clip's saturated 2.25 Mb/s held for all five minutes, the file would be ≈ 86 MB. That is a continuous-motion upper
    bound, not a measurement.
  - The R-7 x264 CRF 20 reference is 20.7 MB for the same five minutes.
- **Recommendation** (for the PO's decision at CP-β; nothing is adopted here):
  - Keep the hardware encoder in **VBR with an 8 Mb/s ceiling**, at the quality V-A and V-B proved. The ceiling bounds quality;
    it is not a target.
  - Never use CBR.
  - Never lower the ceiling to save size: 4 Mb/s measurably loses quality.
  - Every export records its own measured bitrate and size.
  - These figures come from synthetic content. CP-γ measures real-shaped content on HONOR before any size statement reaches
    users.
  - **No duration cap.**
- **Unchanged frames** (the PO's "reuse without quality loss"):
  - **The mechanism (B′0):** a frame whose facts and pixels equal the previous frame's is not rendered again. The previous
    rendered texture is resubmitted to the encoder, which codes it at near-zero bits with no quality change.
  - **The limit:** COSMOS's atmosphere drifts with presentation time (`frame.tsx`), so equal facts do not mean equal pixels. B′0
    applies to a hold only if VG-CP2A decides holds are drift-free.
  - CP-α measures this with the static-scene check (§22.6).

### 22.4 D-3 — the private export boundary against the existing contracts (read-only reconciliation, CP-α)

**Finding (it binds CP-β's design): a FINALIZED V2 version bound to an I-06C package is a precondition to *render*, not only to
distribute.**

The sources:
- WP0 v0.3.1: AR-06, §3, §12 and D-AUTH-01;
- the CP0 approval package v1.1: §0.1 5b and §C.5 ("PREVIEW_READY is refused");
- the S8B-01 record: "a video file is rendered only for a destination".

In-app playback admits PREVIEW_READY (CP0 §C.4). An export "under the same authority as in-app playback" would therefore
bypass these clauses. **D-3 excludes that route.**

The consistent reading is:
- A CP2-A.2 export begins only as a DOWNLOAD / SHARE-bound I-06C package.
- `prepare_replay_distribution_package_v1` stays fail-closed in production. The analytical subject authority answers
  `UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT`, and the CW2-08 prerequisites answer `NOT_EVALUATED` (`0105`).
- **No production export opens before `QAN-BL-PRIV-06` closes.**
- CP2-A.2's proofs run on synthetic content, with the seam substituted in a disposable database (WP0 AR-10, PRIV-10). That
  proof does not count toward PRIV-06.

A non-distributed "private video" category would contradict S8B-01 PO decisions 5 and 9 ("the private Replay keeps no video
at all"). It is not proposed.

| Mandatory check | Today (in-app playback) | The export must |
|---|---|---|
| Ownership (creator only) | Enforced in the database (`0196` `transient_source_readable_v1`; every read `a.user_id = p_user_id`) | Check at export start (package preparation under `auth.uid()`) and at every audio read. Files stay only in app-private storage |
| FINALIZED V2; PREVIEW_READY refused | Not applicable to playback | Check at export start, for the render itself, with a test that refuses PREVIEW_READY (WP0 V-A) |
| I-06C package; analytical authority (D-AUTH-01, D-07); CW2-08 | Not openable | Check at export start. Production stays fail-closed; the seam is substituted only in a disposable database. D-07 must be dispositioned before CP2-A.2 claims more than a synthetic proof |
| Recording consent (PRIV-W) | Correctly not checked on reads (withdrawal blocks new recording acts only) | Invent no new consent check |
| Retention (30-day anchor) | Enforced (`recording_readable_v1`; artifact `expires_at = least(now + 58 min, source end)`) | Check at start and at every read. Device intermediates end no later than the artifact's own `expires_at`. The unsaved MP4 is deleted at source end |
| Deletion / account erasure | Enforced (in-stream re-check every 5 s; device V-32 PASS) | Downloaded bytes cannot be recalled, so the device re-checks with the server **before the final commit** (PRIV-02) and deletes everything on refusal (PRIV-03). Crash cleanup runs at app start |
| Revalidation before commit | Enforced for playback | Needs a server-side truth-and-currency revalidation that the device can call (part of the D-OWN-01 delta). The device writes a `.partial` file and renames it only if `ok && framesOut == framesIn` |
| `PERSONAL_REPLAY` gate | Inherited through the gated Replay commands | Inherit it; keep it closed |
| `REPLAY_AUDIO_DISTRIBUTION` and the other voice gates | Seeded DISABLED, **with no runtime consumer** | Bind fail-closed at export start and at the CP2-B hand-off. Never open it in CP2-A |
| Live call active (INFRA-07-04) | Checked at request (`LIVE_CALL_ACTIVE`) | Check at every audio request; on the device, an active call cancels the export (D-5) |
| A playback artifact is never a render input (CP0 5b, §C.4) | Enforced | **The video-grade audio needs its own owner kind**. `0196` allows only `LISTENING` / `REPLAY_PLAYBACK`; this is `0206`'s candidate content (D-4) |
| No file written on the device (CA-07B-1 point 1; CP1-B A-2) | Enforced | A narrow exemption for the export kind only: one app-private audio file, deleted after the mux |
| No private video library (AR-06, PRIV-04) | — | An unsaved device MP4 is a bounded temporary file, deleted at source end and on failure, cancel or crash. It becomes the user's copy only through an explicit save or share (CP2-B) |
| Sanitization | — | CP2-B. The device-written MP4 carries no metadata *(CORRECTED 2026-11-30 by CP2-B, §23.3: this was wrong. Both platforms' muxers write creation and modification times, handler names, a language and, on iOS, `avc1`'s `chrm`. CP2-B's `QANDEEL_REPLAY_EXPORT_SANITIZATION_V1` rewrites the file in place after faststart, before it is kept, without changing a byte from `mdat` on. The row is kept as written.)* |

### 22.5 D-10 — the affected WP0 v0.3.1 clauses (on-device picture, server audio)

| Clause | Disposition |
|---|---|
| §2 "no render outside the phone"; §5 rendering "server-side / on demand"; §5 execution "Dedicated Replay Compute Pool" | **AMEND.** Picture rendering, A/V composition and the mux run on the owner's device, on demand, only for a FINALIZED V2 version bound to an I-06C package. Audio preparation and every server read stay on the Dedicated Replay Compute Pool, unchanged. |
| §5 video "H.264 Main — Level 4.0" | **KEEP.** V-A measured High@4.0, so the profile (E-01) is a PO decision at CP-β. |
| §5 audio "AAC-LC — 48 kHz — Mono" | **KEEP** as the container specification, **or AMEND** to 24 kHz by PO decision. See the audio facts below. |
| §5 encoder choice (BtbN / openh264 / GPL; D-TECH-02) | **NOT APPLICABLE** to video, which uses the platform encoders. **KEPT** for audio: the pinned ffmpeg 9.0.2 native `aac` on the pool. |
| §5 "video audio is a separate encoding contract" | **KEEP.** This is exactly D-2 / A-2′'s video-grade variant. |
| AR-05 "Replay Media Compute Pool only; no worker on live servers" | **AMEND.** All server-side Replay processing (video-grade audio preparation, transient delivery, delivery files) runs only in the pool, with no Live Voice worker and no fallback. The picture and the mux run on the owner's device, pre-empted by that user's live call. |
| AR-06 | **KEEP** verbatim. **ADD** the bounded-temporary-file rule for the unsaved MP4 (§22.4). |
| AR-07 (split, not refuse) | **KEEP.** It applies to the audio job's 150 s cap and to device limits. |
| AR-02 / 03 / 04 / 08 / 09 / 10 | **KEEP.** |
| §8 pipeline and the expected delta | **KEEP** the stages, with placement noted. **AMEND** the delta: a new transient owner kind for video-grade audio, the package binding and a commit revalidation read. A render job row is probably unnecessary. |
| PRIV-04 / PRIV-05 | **AMEND.** "On the server or on the device"; the device intermediates (audio artifact, PCM, `.partial`, frame buffers) are app-private, not backed up, deleted on every exit and at app start after a crash, and kept no later than the artifact's `expires_at`. |
| PRIV-01 / 02 / 03 / 06 / 07 / 08 / 09 / 10 | **KEEP.** |
| PERF-01 (pool only) | **NOT APPLICABLE** to the render. **KEPT** for audio preparation. |
| PERF-02; PERF-05 / 06 | **KEEP** for the server jobs. The device adds pre-emption by a live call and a verified `.partial` rename. |
| PERF-03 V-24a-video; PERF-04 / D-PERF-01 V-24b | **AMEND** only the load wording, to "CP2-A's real server load: video-grade audio preparation plus transient downloads". The method, the two environments, V-35b, the pool-isolation proof and the pool alerts are **KEPT**. |
| §11 cost | **KEEP** the content-free server facts. **ADD** the device wall time, battery, thermal state and peak storage, content-free. |
| SPIKE-01 / D-TECH-01 (headless server Skia) | **AMEND** to on-device RN Skia 2.7.0, imperative. The SPIKE-03 / 03T thresholds are **KEPT**. |
| SPIKE-05 (pool thread limit) | **AMEND** to a device profile. The pool limit applies only when measuring audio preparation. |
| SPIKE-04 / D-SYNC-01 (≤ 1000/30 ms after decode) | **KEEP.** **ADD:** the server AAC file's own encoder delay is honoured at the remux, because MediaMuxer writes no edit list (T4: +42.79 ms; retimed: 0.12 ms). |
| D-DEV-01 | **KEEP.** **ADD** the capability gate (D-7). |
| D-OWN-01 | **AMEND** as in §8 above. The next free migration is `0206` (D-4). |
| D-DUR-01 (no Replay maximum) | **KEEP.** |
| CP0 R-5 / S8B-01 "both tracks never leave the store as separate files" | **AMEND** the placement only. **KEEP** the rule: A-2′ sends one mixed file, so `READABLE_OBJECT_TRACKS = ['NOTE']` stays, and CA-RL-01's per-window track release is superseded. |
| CP1-B A-2, V-32, §20; CA-07B-1 point 1 (no device file) | **KEEP** for listening and playback. **AMEND** for the new export kind only (§22.4). |
| INFRA-07-01 | **AMEND.** The video rendering and A/V sync of a private export run on the owner's device. Everything server-side stays on the pool. INFRA-07-01a / 01b / 01c / 01e and 07-03 are **KEPT**. |

**The server-load isolation that still applies to audio preparation (D-10: not removed):**
- Placement and roles:
  - the Replay pool only, with no fallback, and `BUSY` / deferral (INFRA-07-01, 01a, 01b, 01c, 01e, 07-03);
  - the role guards (`replay-compute-role.ts`; placement `REPLAY_POOL | NONE`).
- The database role `qandeel_replay_media`:
  - CONNECTION LIMIT 10;
  - `statement_timeout` 5 s, `lock_timeout` 1 s, idle-in-transaction 10 s.
- Jobs:
  - the reaper, and the independent `REPLAY_WATCHDOG` every 60 s;
  - worker concurrency 1;
  - ≤ 2 sets per user and ≤ 32 pending;
  - a 60 s lease with 3 attempts.
- Per-job limits:
  - the wall cap of 20 s + 0.03 ms per media ms, at most 150 s;
  - 128 MiB of scratch per job, with ≥ 1 GiB free;
  - `-threads 1 -filter_threads 1`.
- `LIVE_CALL_ACTIVE`.
- D-06.7: First Audio ≤ +25 ms p50 and ≤ +50 ms p95.
- V-24a, V-24b, V-35b and the pool alerts.

**The audio facts behind "upsampling alone is not a quality improvement":**
- **The native rates:**
  - USER track: Opus 16 kHz mono (≈ 24 kb/s);
  - QANDEEL track: Opus 24 kHz mono (≈ 32 kb/s, from 24 kHz TTS PCM);
  - Voice Notes: AAC-LC 16 kHz.
- **24 kHz is enough.** The highest native rate is 24 kHz, so a 24 kHz output keeps every source without downsampling.
  48 kHz is a compatibility property only: it upsamples QANDEEL 2× and USER 3×.
- **The limiter is the bitrate.** The real quality limit is the listening contract's **32 kb/s** AAC, a second lossy generation
  at or below the sources' own bitrate. Preserving the original quality therefore needs:
  - a higher video-grade bitrate;
  - a single encode;
  - a device mux without re-encoding, with the pauses and boundaries materialized inside the server file.
- **Open (PROPOSED, a PO decision at CP-β):** 24 kHz vs 48 kHz, and the video-grade bitrate. Both are NOT MEASURED.
- **Incremental server cost (estimate, NOT MEASURED):**
  - decode work is unchanged;
  - encode work scales with the output samples and the bitrate;
  - storage and egress scale linearly (≈ 240 KB per minute at 32 kb/s; ≈ 720 KB per minute at 96 kb/s);
  - each export is one extra mix set, because the listening artifact cannot be a render input;
  - it is measured under the amended V-24a in CP-β / CP-γ.
- For comparison, a 60-minute listening file took 34.8 s against the 128 s cap (§13).

### 22.6 CP-α — SPIKE-03T, VG-CP2A and READ-01 (AUTHORIZED 2026-11-28; DELIVERED for the PO's review 2026-11-28)

**Why SPIKE-03T is first.** WP0 v0.3.1 C.6 says a G-text FAIL blocks Gate 3 until SPIKE-03T re-passes. REPLAY-LOCAL-02's G-text
check FAILED 0/6 with the production `SYSTEM_LIVE_WEIGHTS` path. The root cause is in code, in two parts:
- React Native Skia 2.7.0's text style maps `fontFeatures` but never `fontVariations`. The HONOR system fonts are variable
  fonts, and fonts.xml selects their weights by axis, so Skia draws them at their default instance.
- Skia's Android font manager prefers the "elegant" Arabic family, while the platform's text stack uses the "compact" one.

**The method** is REPLAY-LOCAL-02's, unchanged:
- Skia draws the labels on the video grid (720 × 1280, 2 px/pt) with four registration squares.
- The same placed labels (from the production `placeLabels`) are shown on screen as the React Native `<Text>` twin of the live
  `LabelLayer`, in CosmosCanvas's own style.
- `gtext-compare.mjs` registers the two images and compares every ink edge. Pass: every edge within 2 px, and the same line
  count.
- The sets are the six-string probe (punctuation, Arabic digits, mixed direction, truncation) and production stages at rest.

**The bounded candidates.** None changes live COSMOS typography; each changes the Skia side only.
- **K0:** the production default, the baseline that failed.
- **K1:** REPLAY-LOCAL-02's device files, loaded directly (`MakeFreeTypeFaceFromData`, which gives default instances only).
- **K2:** the system font manager's own typefaces at each weight (`FontMgr.System().matchFamilyStyle`, which applies
  fonts.xml's axes), registered under one family per script, using the Arabic family the platform uses.
- **K3:** K2 with a weight sweep, to absorb the device's `font_weight_scale`.
- **K4:** platform text rasterization through a native module. It is proposed only if K2 and K3 fail, and is not built in CP-α.

**VG-CP2A** (WP0 Annex D) is prepared from three sources:
- the **production** `replayCosmosFrame`, over the fixture's production timeline, camera plan and stages, in Arabic / RTL and
  English / LTR;
- stills extracted at the same instants from the recovered V-B;
- CP2-A.1's in-app HONOR sheets, for the composition and the reading areas.

It shows the composition, the camera motion, the reading areas, the ar / en labels, the static-scene behaviour and the closing
display. For the closing display, the last moment is disclosed at t = durationMs, with frames at durationMs − 1 frame,
durationMs, and 0.5 / 1 / 2 s after.

**The proof harness** is outside the repository (`QANDEEL_REPORTS/S8B-07/CP2-A.2/cp-alpha/`).
- It is built as a separate package, `com.qandeel.mobile.s807cp2a2a`, with the CP2-A.1 recipe: the proof files are copied in
  untracked and removed after the build, and the Product entry is restored.
- It is driven by explicit-component deep links.
- It uploads its outputs to a loopback server on the PC.
- It uses synthetic data only.

**Results (HONOR ALI-NX1, 2026-11-28; DELIVERED for the PO's review — CP-α stops here).** The evidence is outside the
repository, in `QANDEEL_REPORTS/S8B-07/CP2-A.2/cp-alpha/`: `out/` holds the runs, `out/board/` the boards, and `apk/` six
proof builds with their hashes. Only explicit-component deep links to the proof package were used: no taps, no setting
changed. The device reads `font_weight_scale = 80` and `font_scale = 1.0`. `zen_mode` read 0 although the PO had enabled Do
Not Disturb; no screenshot was taken while a notification was showing.

*SPIKE-03T.* The comparison is G-text, with each ink edge within 2 px.

| Candidate | Probe set (6) | Production stage sets (S5, S12, S18: 5 labels) | Worst |
|---|---|---|---|
| K0 — production (`SYSTEM_LIVE_WEIGHTS`, 700 / 500) | 1 / 6 | 1 / 5 | 8 px |
| K3 — default collection, 500 / 400 | 2 / 6 | — | 6 px |
| K3 + strut (Latin) / + primary-ascent baseline rule | 1 – 2 / 6 | — | 8 px (both overcorrect the vertical) |
| K2 — the system manager's `sans-serif` (axes applied), 500 / 400 | 2 / 6 | — | 6 px |
| **K1 — the compact Arabic file (`HONORSansVFArabicUI.ttf`) + `HONORSansVFNormal.ttf`, 500 / 400** | **5 / 6** | **4 / 5** | **4 – 5 px (P1); 3 px (S12 T3)** |

What the measurements establish:
- **Horizontal: weight.** Skia drew heavier than the platform; at 700 / 500 the Arabic was about 2.5 % wider. At 500 / 400 every
  width matches within 2 px (the platform applies `font_weight_scale = 80`). The system manager applies the fonts.xml weight
  axis for Latin `sans-serif` (advances 1108 / 1115 / 1131 at 400 / 500 / 700).
- **Vertical: the Arabic face.** With the default collection, Arabic labels sat lower in proportion to size (about 0.15 ×
  the font size). Neither a Latin strut nor a primary-ascent baseline rule corrects it; both overcorrect, by a ratio that is
  not constant. Registering the compact Arabic file explicitly (K1) removes the offset: every dy is within 1 px.
- **The remaining failure is weight on the large major Arabic label** (P1, 23 pt): 7 – 8 px narrower. A font loaded from a
  file gives only its default instance; requesting 700 does not thicken it. React Native Skia 2.7.0 maps `fontFeatures` but
  never `fontVariations`, and exposes no typeface-variation API. Its `FontMgr.matchFamilyStyle` returns a wrapped NULL for an
  unknown family, which crashes on the next method call, so only listed families are safe. The unnamed `und-Arab` fallback
  families are reachable only through Skia's internal `%.2x##fallback` names; that route was not taken.
- **Proposal (for the PO; nothing adopted):** K1 at 500 / 400, plus one of the following for the major Arabic weight:
  - (a) a minimal patch of React Native Skia that maps `fontVariations` in the text style, so the compact file can be drawn
    at fonts.xml's own `wght`;
  - (b) K4, platform text rasterization through a native module.

  Live COSMOS typography is not touched by either. iOS G-text is **NOT TESTED** (it needs a CI cycle).

*VG-CP2A.* The production `replayCosmosFrame` renders the `replay02-long` fixture with the production timeline, camera plan
and stages: 89 frames each in Arabic / RTL (`out/vg/long-ar`) and English / LTR (`out/vg/long-en`), plus the closing scenario
(`out/vg/long-ar-closing`). The fixture's topic names are mixed Arabic and English, so the English board is the same content
in LTR.
- **Causality (F2).** Over all 9,000 frames of each run, 0 frames show knowledge before its disclosure frame.
- **Closing display.** With the last moment available at t = durationMs, frame 8999 shows moment 17. Moment 18 appears only
  from t = 300,000 ms, and the frames 0.5 / 1 / 2 s later are identical in composition (`board/vg-3-closing-tail.png`).
  How long the player holds it is the Visual Gate's decision.
- **Camera (REPLAY-LOCAL-02's own `camera-metrics.mjs`, unchanged).** Production plan: 25 segments (6 APPROACH_TOPIC,
  8 REVEAL_CONNECTION, 8 FOLLOW_CONNECTION, 2 FRAME_ESTABLISHED_TOPICS, 1 CLOSING_OVERVIEW); peak 41.2 px/frame; boundary
  ≤ 0.06 px/frame; 0 hold frames moved; 0 future violations. V-B's v1 plan, for comparison: 27 segments; peak 58.2;
  boundary ≤ 0.44.
- **Static scene.** Inside the longest hold (frames 3229 – 3686), consecutive frames differ in 0.44 % of channel values, at
  most 2 / 255: the atmosphere's drift. Holds are therefore not bit-identical; B′0's frame reuse needs the VG's decision on
  drift during holds.
- **Production vs the recovered V-B** at seven identical instants (`board/vg-1-ar-production-vs-vb.png`): the same
  composition, palette and framing. The differences are timing only (RL02's v1 plan), plus RL02's own marker square on V-B
  frame 8037.
- **Reading areas.** In the crowded closing overview the labels are small and some lose contrast against same-hued nodes,
  which led to READ-01 below.
- Informational: `drawAsImage` of a production frame takes a median of 59 ms (p95 83 ms) on the JS thread. D-1's off-thread
  imperative export is CP-β.

*READ-01 — the narrow readability fix (PO direction 2026-11-28: keep the colourful topic / world look; fix contrast only).*
The production frame is drawn without labels, and its labels are then re-drawn by a replica of `frame.tsx`'s label pass. The
replica in the production style differs from the production frame by **0 bytes on all 10 frames checked**. Two candidates,
neither changing a world colour, a position or a size:
- **F1:** the text colour unchanged, plus a tight dark halo (two 2.5-pt shadows under the existing glow);
- **F2:** the text lifted 60 % toward white, keeping its hue, plus the same halo.

The boards show current / F1 / F2 in Arabic and English, on bright (gold) and dark (magenta, purple) backgrounds, and in the
crowded multi-topic overview:
- `board/read-ar-current-F1-F2.png` and `board/read-en-current-F1-F2.png`;
- `board/read-closing-current-F1-F2.png`;
- full-resolution crops: `board/read-crops-crowded.png` and `board/read-crops-bright-dark.png`.

F1 helps modestly. F2 makes every label legible, including the purple «العمل والقلق» that the current rendering nearly loses
in the crowded overview. **Recommendation: F2** (the PO's "dynamic contrasting text colour + subtle halo"), applied to the
Replay label pass only. Whether the live `LabelLayer` adopts the same treatment, for consistency, is a PO decision outside
CP-α. Nothing is implemented in product code.

### 22.7 Not done in CP-α, and kept

- No product code, migration, deployment, paid experiment, standalone CI cycle, push or merge.
- CP-β (the implementation) and CP-γ (HONOR, the iOS simulator and the closure) are **not authorized** (as written at the first CP-α delivery; §22.8 since authorizes CP-β conditionally, after G-text PASS and the PO's final Visual Gate confirmation).
- iOS G-text is **NOT TESTED** in CP-α, because it needs a CI cycle, which is not authorized.
- Kept, not deleted:
  - the feasibility videos;
  - the proof applications;
  - the worktrees (`E:\rl01`, `E:\cp2a1`, `E:\cp2a2docs`);
  - the implementation artifacts.

  The removal of CP2-A.1's HONOR proof app still awaits the PO.
- Unchanged:
  - every release blocker (`QAN-BL-INTEL-07`, `QAN-BL-VOICE-10`);
  - every deferred finding, including `QAN-BL-MOB-06` (MEDIUM, DEFERRED — OWNED by S8B-07; H-6: 5 stalls across 4 runs,
    66.6 – 99.9 ms, cause unknown; the budgets unchanged);
  - every scoped exception.

### 22.8 The Product Owner's CP-α visual decisions and the bounded CP-β authorization (2026-11-28, binding)

| Item | The direction, as given | What it binds |
|---|---|---|
| READ-01 | **F2 is approved exactly**: the label text lifted 60 % toward white, keeping its hue, plus the thin dark halo. | Colours, geometry, positions and sizes are preserved; no background cards. Applied **consistently to the in-app Replay and the exported video labels**. Live COSMOS is **not** modified in this task. |
| SPIKE-03T | **K1 is the direction and option (a) the correction.** | The smallest isolated correction for the missing variable-font weight. Skia's default behaviour is preserved outside the affected Replay typography path. No HONOR-specific weight compensation hardcoded globally; no broad Skia upgrade or fork; no separate native text-rendering architecture. The 4 – 5 px and 7 px discrepancies are reconciled; Arabic shaping, mixed direction, truncation and English rendering are preserved; the G-text criteria are met **without weakening them**. Only the remaining targeted typography validation runs. **If the narrow correction cannot succeed, stop and report the exact limitation before expanding scope.** iOS remains subject to validation. |
| Camera | The camera motion is **accepted**. | The causal frame rule (F2, §22.1) is preserved. |
| Holds | Freeze the atmospheric drift during **genuinely unchanged** hold scenes **in the exported video**. | Exact-frame reuse (B′0) where the complete frame state is unchanged; full-quality rendering whenever the camera, the knowledge, the labels or the scene state changes. |
| Closing | Hold the final valid historical map for **two seconds** after the content ends. | No closing card, logo, music or new element. The in-app closing policy is **not** changed. |
| Preview | A **short representative moving preview** for the final confirmation of motion and reading composition. | Neither completed five-minute feasibility video is repeated (D-11). |
| CP-β | **Conditionally authorized**, after **G-text PASS** and the PO's **final Visual Gate confirmation**. | The same task, branch and single PR; no separate engineering task for the typography correction. The on-device rendering and encoding evidence is reused. Video generation stays **on the user's phone, on its GPU and hardware encoder**. Live Voice priority, the privacy gates, historical truth, visual fidelity and the CP2-A.1 experience are preserved. **No production deployment or merge without explicit PO authorization.** |

### 22.9 CP-α continuation — option (a), the remaining G-text validation and the moving preview (2026-11-28; G-text PASS on Android; awaiting the PO's final Visual Gate confirmation)

The evidence is outside the repository, in `QANDEEL_REPORTS/S8B-07/CP2-A.2/cp-alpha/`, on the same terms as §22.6:
- proof builds 7 – 9 of the separate package `com.qandeel.mobile.s807cp2a2a`, with their hashes in
  `apk/ALL-BUILDS.SHA256SUMS.txt`;
- explicit-component deep links only, no taps, no setting changed (the device reads unchanged: `font_weight_scale = 80`,
  `font_scale = 1.0`).

No product code changed. Live COSMOS typography and the CP2-A.1 experience are untouched.

*Option (a): the smallest correction.*
- **What it changes.** One file of React Native Skia 2.7.0, `cpp/api/JsiSkTextStyle.h`
  (`cp-alpha/rnskia-patch/rnskia-2.7.0-fontVariations.patch`, 38 lines). The text style's declared but unmapped
  `fontVariations` (`{ axis, value }[]`, already in the library's TypeScript type) now maps onto skparagraph's own
  `TextStyle::setFontArguments`.
- **What it leaves alone.** A style without `fontVariations` is built exactly as before, and nothing in the product passes it
  today, so Skia's default behaviour outside the Replay typography path is unchanged. There is no Skia upgrade, fork or new
  native text architecture.
- **How the proof used it.** The proof builds applied it to the shared `node_modules` for the build only and restored the
  original byte for byte (SHA-256 `11b96f43…` before and after every build).
- **Left to CP-β.** The production mechanism, an in-repository patch applied at install, is CP-β's to implement, on both
  Android and iOS (iOS compiles the same file).

*K1V: K1 with nothing device-specific hardcoded.* Every input is read from the platform at run time:
- **Faces.** They come from the platform's `/system/etc/fonts.xml`: Latin is `sans-serif` (with its `opsz` stylevalue), and
  Arabic is the first `und-Arab` `variant="compact"` family, the one Android's TextView draws. On this phone those are
  `HONORSansVFNormal.ttf` and `HONORSansVFArabicUI.ttf`.
- **Weight.** It is calibrated at run time. Reference strings are laid out by RN `<Text>` (the live labels' renderer) at
  the live weights 700 / 500. Their widths are matched by bisection over the variable font's `wght`, separately for Arabic
  and Latin.
  - On this phone: 700 → `wght` 513.2 (Arabic) / 515.9 (Latin); 500 → 375.6 / 377.1.
  - The patch is shown effective: the Arabic reference widens monotonically from 719.2 pt at `wght` 100 to 853.7 pt at 900.
  - The values are identical on every run.

Two further platform rules emerged from the measurements. Both are read from the platform, neither is a device
constant, and K1V now follows both:
- **RN's own text size.** On Android, React Native 0.86 draws a font at `ceil(size · scaledDensity)` device pixels
  (`TextAttributes.kt`, `TextAttributeProps.kt`). For S12's 14.22 pt at density 3.25 that is 47 px, not 46.22 (+1.7 %), which
  matches the measured width ratio of 1.017. iOS draws the size as given.
- **Rounding unit.** skparagraph rounds its line metrics in its own layout unit (`applyRoundingHack`, on by default and not
  exposed by RN Skia). Laid out in points under the video's ×2, the baseline moved in whole points (2 video px). The
  Replay label paragraph is therefore laid out in device pixels and drawn at 1 / density, the unit Android itself rounds in.

*G-text (unchanged criteria: every ink edge ≤ 2 px, same line count).*

| Build | Candidate | Probe (6) | S5 | S12 | S18 | Worst |
|---|---|---|---|---|---|---|
| 6 (§22.6) | K1, 500 / 400 | 5 / 6 | 2 / 2 | 1 / 2 | 1 / 1 | 7 – 8 px (P1) |
| 7 | K1V, calibrated `wght` | 6 / 6 | 2 / 2 | 0 / 2 | 1 / 1 | 3 px (S12) |
| 8 | + RN's text size rule | 5 / 6 | 2 / 2 | 2 / 2 | 1 / 1 | 3 px (P6) |
| **9** | **+ device-pixel layout** | **6 / 6** | **2 / 2** | **2 / 2** | **1 / 1** | **2 px — 11 / 11 PASS** |

How the earlier discrepancies reconcile:
- **The 7 px on P1 (the major Arabic label)** was weight: the calibrated `wght` brings it to 2 px.
- **The 4 – 5 px** came from the face (vertical) and weight (horizontal).
- **S12's 3 px** was RN's text size rule.
- **The size-dependent 2 px steps** were the rounding unit.

What the result covers:
- **Repeatability.** A repeat of the probe and S12 gives the same PASS and a bit-identical Skia image.
- **Preserved rendering.** Arabic shaping and mixed direction (P2, P4, S5 / S12 T3) are preserved, as are truncation (P5,
  P6: the same cut point and ellipsis) and English.

Margins, stated plainly:
- Five edges sit at exactly 2 px.
- A measured centroid bias of up to 2.5 px (Skia lower) remains on some Arabic and mixed lines. It is within the gate,
  whose criteria are unchanged.
- **iOS G-text is NOT TESTED.** K1V's fonts.xml face selection and RN's ceil rule are Android's. iOS needs its own
  equivalent, the platform's system faces, and validation in CP-β / CP-γ.

*The short moving preview (the PO's final confirmation of motion and reading composition).*

Three clips, encoded on the HONOR by its hardware encoder from the GPU texture of a Skia offscreen surface:
- encoder: REPLAY-LOCAL's module, `c2.qti.avc.encoder`, H.264 Main@4.0, VBR 8 Mb/s, MP4 with `moov` before `mdat`;
- video only: the audio spec is unchanged until CP-β (D-2);
- files in `cp-alpha/out/preview/`.

The preview draws the production frame through a mechanical replica of `frame.tsx` that only adds a drift-clock input. The
replica equals the production frame byte for byte (0 differing bytes on 3 frames, checked before each clip). The approved
behaviour is applied in the proof only:
- **Labels.** F2, drawn with K1V.
- **B′0.** A frame whose complete state (camera, anchor, segment, knowledge, reveal mix, attention) equals the previous
  one's is not re-rendered; the same texture is submitted again.
- **Drift.** The atmosphere's drift clock advances only on changed frames, so a genuine hold is frozen and the drift
  resumes without a jump (the largest drift step is one frame, 1 / 30 s).
- **Closing.** The final valid map is held two seconds after the content ends, with no card, logo, music or new element.

| Clip | Content | Frames | Rendered / reused | On-phone time | SHA-256 |
|---|---|---|---|---|---|
| `preview-ar-mid.mp4` | 41 – 64 s, Arabic / RTL: a disclosure, the approach, a 12.8 s frozen hold, two disclosures with camera moves | 690 (23 s) | 237 / 453 | 13.0 s | `160b6076…` |
| `preview-en-mid.mp4` | The same window, English / LTR | 690 (23 s) | 237 / 453 | 13.1 s | `4e7b3381…` |
| `preview-ar-closing.mp4` | The last 6 s, the final disclosure (the closing display) and the 2 s hold | 240 (8 s) | 57 / 183 | 4.6 s | `62d612a7…` |

The five-minute feasibility videos were not repeated (D-11).

*State.* G-text PASSES on Android (HONOR). Under §22.8, **CP-β starts only after the PO's final Visual Gate confirmation**
on these clips. Nothing was pushed, merged or deployed. Every release blocker, deferred finding (`QAN-BL-MOB-06`) and
exception is unchanged.

### 22.10 CP-β — AUTHORIZED 2026-11-28; CP-β.1 (label typography, export schedule) and CP-β.2 (the Android encoder module and the export engine) DELIVERED for the PO's review; the off-thread renderer, CP-β.3 and CP-β.4 open

*The Product Owner's acceptance (2026-11-28, binding):*
- **CP-α is CLOSED.** The three moving previews and the final Visual Gate are accepted, together with:
  - K1V and the isolated `fontVariations` correction;
  - G-text 11 / 11 on HONOR, with the criteria unchanged.
- **Already confirmed:** READ-01 F2, the camera motion, the frozen drift with B′0 reuse in genuine holds, and the two-second closing hold.
- **iOS typography validation stays mandatory.** NOT TESTED is not PASS.
- **CP-β is authorized** within this task, its branch and its single PR:
  - it reuses the recovered on-device implementation and the completed feasibility proofs, without repeating them;
  - the video is generated on the user's phone, by its GPU and hardware encoder, preserving visual quality, original-audio fidelity, privacy, historical causality and the absolute priority of Live Voice;
  - the typography patch is integrated reproducibly, with regression protection, and live COSMOS is unchanged;
  - the CP2-A.1 experience, every release blocker, deferred finding and scoped exception, and the five local documentation commits are carried forward.
- **Out of scope:** CP2-B, semantic-understanding corrections, TTS corrections and hosted deployment.
- **Stop** at the next review checkpoint. No merge or production deployment without the PO's explicit authorization.

*The Product Owner's clarification (2026-11-28, binding):*
- **The internal split is accepted.** CP-β.1, β.2 and β.3 stay within this task, its approved contract, branch and single PR, with no standalone tasks, contract cycles or CI cycles between them.
- **The accepted in-app Replay opening speed is protected:** cold 87 – 105 ms, warm 47 ms. A typography fallback timeout must not delay the first visible frame.
- **Typography calibration is cached or prepared ahead,** with no visible font switch and no layout jump.
- **Cold and warm opening are measured** in the consolidated device validation (CP-γ). HONOR tests are consolidated wherever practical.

The internal steps:
- **CP-β.1:** the Replay label typography and the export frame schedule;
- **CP-β.2:** the Android encoder module, the export engine, and the off-thread renderer with its parity gate;
- **CP-β.3:** the server's video-grade audio (`0206`);
- **CP-β.4:** the iOS writer.

*CP-β.1, what ships (mobile only).*
- **Option (a), reproducibly.**
  - The 38-line patch is now in the repository: `apps/mobile/patches/react-native-skia-2.7.0-fontVariations.patch`.
  - The root `postinstall` applies it at every install (`apps/mobile/scripts/apply-native-patches.mjs`). The applier is pinned and fail-closed:
    - the installed version must be the patch's (2.7.0), or the install FAILS, so an upgrade must re-decide the patch;
    - an original file (SHA-256 `11b96f43…`) is patched by exact context and must reach `7cee09e9…`, byte-identical to the CP-α proof builds;
    - an already patched file is left as it is;
    - any other content FAILS and is left untouched;
    - an install without the package is skipped.
  - Both files sit under `apps/mobile/`, so the change-aware gate classifies them as native impact and the native build fingerprint includes them. Android and iOS compile the same patched header.
- **K1V in production** (`replay-cosmos/label-typography.ts`, `ReplayLabelCalibrator.tsx`). It is the CP-α method, unchanged:
  - the faces come from fonts.xml;
  - `wght` is calibrated by bisection against hidden RN `<Text>` references at 700 / 500, per script;
  - text sizes follow RN Android's rule, and labels are laid out in device pixels.
- **Prepared ahead, never awaited** (the PO's clarification).
  - **No timeout.** The first CP-β.1 draft had the Replay wait up to 1.5 s for the calibration; it was removed before delivery.
  - **The warm-up.** `ReplayLabelWarmup` is mounted with the always-present Replay player while no Replay is open. It calibrates once the JS thread is idle (`requestIdleCallback`, never a timer). Its reference texts are hidden: opacity 0, no touches, hidden from accessibility.
  - **The result is held for the app's life,** per density and font scale.
  - **Opening a Replay.** A Replay reads what is settled **when it opens** and keeps it for its whole life:
    - its first frame waits for nothing new;
    - its typeface never switches while it is shown;
    - a Replay opened before the warm-up settles draws the live weights (+ F2) to its end.
- **Safe failure.** Any failure settles on the live system weights exactly as before, never on a guessed weight. Failures include:
  - no fonts.xml family, or a face that does not load;
  - a face that does not respond to `wght`;
  - a reference outside the face's range.
- **iOS** draws the live weights (+ F2) until its own validation (below).
- **READ-01 F2 in the frame** (`frame.tsx`). Every Replay label's colour is lifted 60 % toward white, keeping its hue, under two 2.5-pt dark halos beneath the live glow. This holds in the app and in the video alike. The new label typography `PLATFORM_CALIBRATED` draws K1V's per-script runs; without faces it is exactly the live-weights path.
- **The in-app Replay.**
  - `ReplayMomentComposite` asks for `PLATFORM_CALIBRATED`.
  - The in-app closing policy and the drift clock are unchanged: the app passes no drift clock of its own.
- **The export's frame schedule** (`replay-cosmos/export-schedule.ts`). It is pure and draws nothing:
  - every content frame lies on the 30 fps grid, followed by the two-second closing hold at `durationMs + j / 30 s`, so the closing knowledge is held and never shown early;
  - B′0: a frame whose complete state equals the previous one's resubmits the previous texture;
  - the drift clock advances one frame per drawn frame only, never ahead of presentation time;
  - the frame function gains the matching `driftMs` input, which defaults to `t`.
- **Live COSMOS is untouched.** No file under `src/cosmos/` changed, and only the Replay frame and its calibrator use `fontVariations`. The contract checks both.

*CP-β.2, what ships (no product entry; production stays fail-closed under §22.4 until `QAN-BL-PRIV-06` closes).*
- **The native module `apps/mobile/modules/qandeel-replay-export` (Android).** It derives from the V-A / V-B proof encoder (§22.2), production-shaped (`ReplayVideoEncoder.kt`).
  - **Encoder:**
    - the phone's **hardware** H.264 encoder only; a software fallback is refused;
    - before Android 10 the platform cannot say which codec is hardware, so no export is offered there (fail-closed, never a name-based guess);
    - Surface input, **VBR** under a ceiling, **Main@4.0** (WP0 §5 KEEP);
    - the frame arrives as the renderer's GPU texture, drawn through an EGL context shared with the renderer's: no CPU readback.
  - **Audio** (`AacPriming.kt`):
    - the server's AAC file is copied unit by unit, **never re-encoded**;
    - it is re-timed by the file's **own stated encoder delay**;
    - a file that does not state a delay is **refused, never guessed** (the T4 / T4b lesson).
  - **Files** (`ReplayExportFiles.kt`). Everything lives in one folder under `noBackupFilesDir`: app-private, never in a backup or a device transfer.
    - The folder is swept at app start (a crash leaves nothing), before each export, and on every exit that does not commit.
    - The module reads nothing outside it.
  - **Finish and commit:**
    - the MP4 is written as `.partial`;
    - `finish` keeps it only if the encoder ended cleanly **and** `framesOut == framesIn`, then faststarts it (`Faststart.kt`, V-B's) into `.ready`;
    - only `commit`, after the server's revalidation, makes the unsaved MP4.
  - **Capability** (`ExportCapability.kt`, D-7, by capability and never by a model list). It names every reason:
    - no hardware encoder, Main@4.0, Surface input or size;
    - low memory;
    - heat;
    - storage, bounded by the VBR ceiling for the Replay's own length (**no duration cap**).
  - **Kept out of the module:** nothing is logged; there is no gallery, shared storage or share (CP2-B).
- **The export engine** (`apps/mobile/src/replay-export/`). It walks the schedule, has each drawn frame rendered, resubmits the previous texture for an unchanged frame (B′0), and stamps frame *k* at *k* · 10⁶ / 30 µs.
  - **D-5, Live Voice first:**
    - no export starts during a call;
    - a call that begins stops it at the next frame boundary, even during the drain or the server's re-check;
    - everything of the export is deleted, the saved Replay is untouched, and the call is never waited on.
  - **D-7:** an export starts only when the phone is capable, and stops at SEVERE heat. The heat is read once per second of video.
  - **PRIV-02 / PRIV-03:**
    - the server re-checks before the commit; a refusal or a failure deletes everything (REVOKED);
    - any cancel, failure or refusal discards the export.
  - **No product surface** imports it (contract).
- **Proposed for the PO's decision** (record values, nothing hidden):
  - the video settings `REPLAY_EXPORT_VIDEO`: 720 × 1280, 30 fps, VBR under an 8 Mb/s ceiling (§22.3 recommendation), 10 s GOP, Main@4.0 (E-01: V-A measured High@4.0);
  - the capability thresholds: start at thermal NONE / LIGHT, stop at SEVERE; at least 512 MiB of available memory; storage of 2 × 1000 B per ms + 64 MiB.

*Open, and why this checkpoint stops here:*
- **D-1, the renderer.**
  - The export's frames must be drawn from the same frame facts **outside the UI and JS threads**, with **raw-render parity** against the app's element tree.
  - Drawing the element tree itself costs 32.9 ms / frame (§22.2), which would break D-8's 150 s budget. That path is therefore **not used as a stand-in**: the engine takes the renderer as a port.
  - The imperative renderer, its off-thread runtime and the parity gate need a device proof. They are the remaining CP-β.2 item; no physical-device test was run.
- **CP-β.3, the server's video-grade audio (`0206`).**
  - It needs the PO's open decisions from §22.5: **24 kHz vs 48 kHz** and the **video-grade bitrate**, both NOT MEASURED.
  - It also needs the incremental cost measurement under the amended V-24a.
- **CP-β.4, the iOS writer** (AVAssetWriter). It cannot be built on this Windows machine.

*Verification.* Local runs, on the branch's own code:
- **Jest:**
  - `replay-cosmos/__tests__/s8b-07-cp2a2-export-typography.test.tsx`: **16 / 16**. It covers F2, the live weights without faces, K1V's runs and units, the pure typography, the warm-up (hidden, idle-only, never holding or switching an open Replay) and the schedule.
  - `replay-export/__tests__/export-engine.test.ts`: **10 / 10**. It covers the grid timestamps, B′0 resubmission, every D-5 / D-7 / PRIV path, and that nothing uncommitted is kept.
  - The full mobile suite: **4 111 / 4 113** (330 suites).
    - The 2 failures are 30 s / 60 s **timeouts** in the replay-player suites, under full-suite load on this machine.
    - They are not caused by this change. With the one ReplayPlayer change reverted in place, a full run still timed out in the same suites (1 failure; the file was restored byte-exact afterwards).
    - The replay-player suites pass alone: **61 / 61**.
- **Kotlin** (`:qandeel-replay-export:testDebugUnitTest`, in a locally generated Android project that was removed afterwards): **6 / 6**. It covers the sweep and the folder bound, the encoder delay, the capability reasons and faststart's offsets. The debug and release Kotlin compile with no warning. CI runs these in the new path-filtered workflow `s8b-07-replay-export-native-tests.yml`.
- **Negative proofs by in-place revert** (no stash; each file restored and its hash checked): **16 / 16 caught**. Ten are CP-β.1's; six are the engine's:
  - an export starting during a call;
  - a call that begins not stopping it;
  - a commit without the revalidation;
  - B′0 removed;
  - heat ignored;
  - an uncommitted export kept.
- **The node contract** `tests/s8b-07-cp2a2-continuous-video-contract.test.mjs`: **8 / 8**. It is wired into `mobile-ci.yml`.
- **Re-anchor.** The S7-03 planted wall-clock edit moves to `const clock = driftMs / 1000;`, with the previous anchor recorded beside it.
- **An existing golden kept.** The test stand-in for Skia paragraphs now records each run's style. The new fields are not enumerable, so the INTEL-LIVE-01 CP3 golden digest is unchanged (it never covered label style).
- **Other checks:**
  - the static contracts that Mobile CI and API CI run as plain `node --test`: **1 858 / 1 858** (129 files);
  - forward safety: **35 / 35**;
  - `tsc` and ESLint: clean;
  - task-closure governance: **25 / 25**.

*NOT TESTED, stated plainly:*
- **iOS: NOT TESTED.**
  - iOS typography (K1V's platform faces and size rule on iOS) is mandatory before closure.
  - So is the iOS simulator interaction this code needs: the in-app Replay with F2, in Arabic and English.
  - Both need the iOS CI lane or a Mac (CP-γ, with the PO's direction to push).
- **HONOR: NOT TESTED, to be done in one consolidated device validation (CP-γ):**
  - the production warm-up calibration;
  - the cold and warm Replay opening against 87 – 105 ms / 47 ms;
  - the encoder module end to end;
  - the renderer's parity and off-thread proof.
- **The encode itself is NOT DEVICE-VERIFIED.** A CI runner has no hardware encoder.

*Unchanged:*
- every release blocker: `QAN-BL-INTEL-07`, `QAN-BL-VOICE-10`, `QAN-BL-MOB-06`, `QAN-BL-PRIV-06`, `QAN-BL-VIS-02`;
- every deferred finding and every scoped exception;
- COSMOS, CP2-A.1, INTEL-LIVE-01 and CALL-ATTR-01, none of them reopened.

Nothing was pushed, merged or deployed.

### 22.11 CP-β continuation (the PO's Q-1 – Q-5, 2026-11-29) — CP-β.2 DELIVERED: the off-thread renderer, its parity gate and the Android export proven on HONOR; CP-β.3 and CP-β.4 open

*The Product Owner's direction "CP-β CONTINUATION / Q-1 – Q-5" (2026-11-29, binding):*
- CP-β.2, β.3 and β.4 continue in this task, its branch and its single PR. No new task, no CP2-B, no deployment or merge without the PO's authorization.
- **Q-1:** the output is 48 kHz; the conversion is server-side only, and upsampling is never claimed as a quality gain.
- **Q-2:** AAC-LC 96 kb/s mono, muxed directly without re-encoding; the encoder delay and the decoded A/V sync are verified.
- **Q-3:** 720 × 1280, 30 fps, Main@4.0, VBR under 8 Mb/s, a 10 s GOP, faststart, no duration cap, exact-frame reuse.
- **Q-4:** the safeguards are accepted; 512 MiB is provisional until measured; storage is checked against the measured peak; heat and cancellation must work even while rendering or encoding stalls.
- **Q-5:** a targeted HONOR proof (off-thread execution, raw-frame parity, exact reuse, a safe cancel that never delays Live Voice), desktop first, without rerunning the five-minute experiments.
- Tests are not weakened, the full jest suite is not rerun to get green, and CI failures are classified.

*The PO's "Bounded execution and scope control" (2026-11-29, binding):* finish the identified plate-parity and audio-download corrections against the approved criteria; do not pursue bit-identical decoded H.264 frames when the differences are legitimate encoding artifacts; establish sufficient off-thread and responsiveness evidence; stop micro-optimizing once the thresholds are met; reuse evidence and consolidate the device tests; no new checkpoint, task or research branch unless a mandatory blocker appears.

*The PO's portability constraint (2026-11-29, binding; not a new task or checkpoint):* the shared rendering engine carries no Android assumption; the GPU context, image ownership, threading and encoder behaviour stay behind platform interfaces; iOS parity, typography, memory, cancellation and encoding validation stay mandatory under CP-β.4 and CP-γ.

*What changed (mobile and the Android module; local commits `fb38a752`, `d6a95736`, `9f6b54d3`, `4b724143`, `0a1881aa`, `9c78b1c6`, not pushed):*
- **The off-thread renderer** (`replay-export/worker-renderer.ts`, `frame-executor.ts`):
  - the JS thread makes the frame plan (`replayFramePlan`, the same plan the in-app element tree draws) and sends it as a wire frame;
  - the export's own worklet runtime records it as a picture, plays it on its own offscreen GPU surface, and reads it back as a raster image;
  - the app's plate and atlas images are drawn as they are; only a texture of another context would be copied.
- **Memory (Q-4).** One pixel buffer serves the whole export; each frame's image is released at once. (A typed array per frame was never collected by either runtime: +2.7 GB over a 77 s export.)
- **The native watchdog (Q-4).** `ExportWatch` every 500 ms on its own thread; STALL after 15 s without progress (PROPOSED); heat at SEVERE; the codec is released off the caller.
- **The audio port.** The server's audio is fetched after the folder's sweep, raced against every stop. Every outcome but DONE deletes every file.
- **The native audio fetch** (`QandeelReplayExport.fetchAudio`, `AudioFetch.kt`).
  - expo-file-system cannot write into `noBackupFilesDir`, so the module fetches the file on its own thread (`qrx-fetch`): https only (or the device's own loopback), into a `.partial` file renamed once complete.
  - A discard closes the connection and sweeps under the lock the rename takes, so a cancelled fetch never leaves a file.
- **The encoder delay (Q-2), corrected.**
  - The platform extractor already applies the file's edit list. `AacPriming.remainingUs` therefore removes only what is left (a first unit at 0: the whole delay; at −delay: nothing).
  - A file whose first unit contradicts its stated delay is refused; nothing is guessed.
- **The audio intermediate.** It is deleted once muxed, whatever the outcome, and on every discard (§22.4).
- **The platform boundary.** `native.ts` names it:
  - the platform side owns the encoder and its thread and GPU context, the private folder, the fetch, the heat listener and the watchdog;
  - a platform's module takes RGBA_8888 premultiplied 720 × 1280 frames;
  - iOS's writer implements the same interface (CP-β.4).
  - The contract pins that the engine, the executor and the worker renderer contain no platform branch.

*How the parity gap was found and closed (bounded; HONOR `cmd=pdiag` / `pplate` / `pnative`):*
- **The reference was wrong first.** An on-screen `<Canvas>` (Reanimated 3) records with RN Skia's native recorder, whose image shader samples linearly, as the executor does.
  - Offscreen `drawAsImage` uses the JS recorder instead. It passes a linear sampling's filter and mipmap to `makeShaderCubic` as B and C, which made the max-38 difference.
  - The parity reference is therefore the production tree through the native recorder, drawn on the UI runtime.
- **The remaining up to 3 / 255** (on about 28 % of the pixels) came from the worker's copies of the plates. RN Skia's `makeNonTextureImage` is `makeRasterImage`, a decoded copy of the app's lazily decoded images.
- **The proof:** the native-recorder tree and the executor are 0 px apart on the JS, UI and worker GPU contexts, and so are the contexts among themselves.

*Device proof (HONOR ALI-NX1, Android 15, AC power, the proof package `com.qandeel.mobile.s807cp2a2a` only; synthetic data and a PC-made tone track; APKs b5 – b8):*

| Check | Result |
|---|---|
| Raw-render parity (export vs the production on-screen frame) | **0 px** at 7 times × calibrated and fallback faces: **14 / 14** (b7). `pnative`: tree = executor = export, 0 px, on every context |
| Full export with audio (b8, 75.6 s content + the 2 s closing) | DONE: 2328 frames (1671 reused), 8.36 MB, H.264 Main@4.0, 720 × 1280, CFR 30, faststart; AAC-LC mono 48 kHz 96 kb/s; wall **51.1 s** |
| Decoded A/V sync (Q-2) | 15 / 15 tone onsets at **0.00 ms**; 3 544 of 3 545 source units (only the wholly priming unit dropped). b7, before the correction: −21.5 ms, two units dropped |
| Exact-frame reuse (decoded) | 1 349 reused frames decode identical; 318 differ (289 of them by 1 luma level, max 33, against up to 191 for drawn frames): the encoder refining static pictures after key frames. Not pursued, per the PO |
| Files after DONE | the committed MP4 only (b7 had also left the 925 509-byte audio: corrected) |
| Cancel by the user / a live call at frame 600 | CANCELLED in **21.6 ms** / **26.3 ms**; discard 2.9 / 2.3 ms on the JS thread; folder empty |
| A live call 1 s into a trickled audio fetch | CANCELLED (LIVE_CALL) in **2.1 ms**; the server saw the phone close the connection after 24 576 B; folder empty |
| A stalled draw (Q-4) | the native watchdog stopped it on its own: FAILED STALL at 15.2 s; folder empty |
| Off-thread (Q-5) | the export's worker runtime 7.9 s CPU, `qrx-gl` 6.6 s, `qrx-codec` 2.2 s over 56 s; the UI thread 4.39 s against an idle 4.43 s over 54 s; the JS thread 6.8 s (the plan's synchronous part p50 0.21 ms, the frame hand-off p50 1.2 ms per drawn frame) |
| JS-thread lag (20 ms sampler) | export p50 13.3 / p95 15.3 / p99 19.8 / max 96 ms; idle p50 13.3 / p95 14.4 / p99 14.7 / max 15.6 ms |
| Memory (Q-4) | b8 RSS 243 – 323 MB; b7 peak 449 MB (PSS 433), about 88 MB above the export's start. The 512 MiB available-memory gate is kept (not lowered) |
| Storage (Q-4) | measured peak 16.7 MB (the `.partial` and its faststarted copy) + 0.9 MB of audio, against the gate of 2 × 1000 B/ms + 64 MiB (the 8 Mb/s ceiling's worst case). Kept |
| Heat | thermal status 0 before and after every run |

*Verification (local, on the branch's own code):*
- **Jest:**
  - `replay-export`: **23 / 23**. The engine has 16 tests:
    - audio after the sweep;
    - a call during the fetch and during a hanging finish;
    - a failed fetch.
  - The worker has 4: the picture path, the image ownership, one buffer, and dispose.
  - Parity has 3.
- **Kotlin JUnit** (`:qandeel-replay-export:testDebugUnitTest`, in the b8 build): **9 / 9**. It covers:
  - the fetch URL rule;
  - a cancelled copy;
  - a refused URL opening nothing;
  - the remaining-delay rule and its refusals.
- **The node contract:** **9 / 9**. `tsc` is clean.
- **Negative proofs by in-place revert** (no stash; each file restored and its hash checked):
  - 25 / 26, then N20 fixed; the engine 12 / 12;
  - the direct-draw revert fails the contract and the worker test;
  - always copying the images fails the worker test.
- **The full jest suite was not rerun** (the PO's Q-direction).

*NOT TESTED, stated plainly:*
- **iOS: NOT TESTED.** The iOS writer is CP-β.4's, and iOS typography, parity, memory, cancellation and encoding stay mandatory before closure (CP-γ).
- **The cold and warm Replay opening** (87 – 105 ms / 47 ms) is measured in CP-γ.
- **The server's video-grade audio** (CP-β.3, `0206`) is not built. The device proofs used a PC-made tone track.

*Open:*
- **CP-β.3,** the server's video-grade audio (`0206`):
  - its own owner kind;
  - one file for the whole presentation, the pauses materialized;
  - 48 kHz AAC-LC at 96 kb/s on the Replay pool;
  - `LIVE_CALL_ACTIVE`;
  - FINALIZED V2 and the package binding, fail-closed;
  - the revalidation read before the commit.
- **CP-β.4,** the iOS writer;
- **CP-γ.**

*Unchanged:*
- every release blocker: `QAN-BL-INTEL-07`, `QAN-BL-VOICE-10`, `QAN-BL-MOB-06`, `QAN-BL-PRIV-06`, `QAN-BL-VIS-02`;
- every deferred finding and every scoped exception;
- COSMOS, CP2-A.1, INTEL-LIVE-01 and CALL-ATTR-01, none of them reopened.

Nothing was pushed, merged or deployed.

### 22.12 CP-β.3 — DELIVERED: the server's video-grade audio (`0206`), in parts, muxed on the phone without re-encoding; the targeted HONOR proof (2026-11-29)

*Under:* the PO's Q-1 / Q-2 (§22.11), the bounded-execution direction and the portability constraint. No new task or checkpoint.

*What changed (local commit `93439c24`, not pushed; migration `0206` not hosted):*
- **The server (`0206`, `database/README.md`).**
  - A third transient owner kind, `REPLAY_EXPORT`. Its subject is the creator's own I-06C DOWNLOAD / SHARE_EXTERNALLY package, AUTHORIZED_FOR_DELIVERY, whose version is FINALIZED V2 and still CURRENT, behind the `REPLAY_AUDIO_DISTRIBUTION` gate (seeded DISABLED; no migration opens it). Every 0196 read, heartbeat, completion, status check and stream re-check asks it again.
  - `voice_private.export_audio_layouts`: the presentation, once per package and immutable (numbers only).
  - The layout is the phone's own presentation clock. Each TEXT item takes the phone's stated pace, within [3500, 12000] ms; no text reaches the server. Each later run takes its boundary pause (SAME_RECORDING ≤ 3000 ms real, otherwise 1500 ms) and each run its 0196 file length. The pauses and the reading time are materialized as silence.
  - **AR-07 (split, not refuse; no duration cap).** The audio is one file per part of at most 20 minutes. This replaces §22.11's "one file for the whole presentation". Each part stays inside the 0196 byte bound (20 min at 96 kb/s is 14.4 MB, against 25 MiB) and the wall cap. A cut is a point of the 64 ms grid (3 AAC units at 48 kHz) inside silence, with 64 ms on each side; only a stretch with no such silence is cut on the grid alone.
  - `server_request_transient_export_audio_v1` records the layout and then asks 0196's one request path. The ledger, `LIVE_CALL_ACTIVE`, backpressure, generations and erasure are therefore the same code, and it inserts no artifact itself. A direct 0196 request of the kind with no layout is refused (`TRANSIENT_NOT_AVAILABLE`).
- **The API.** `EXPORT_AUDIO` is 48 kHz AAC-LC 96 kb/s mono (Q-1 / Q-2); playback stays 24 kHz / 32 kb/s. `transient-export-plan.ts` mixes a part from its runs. The route is `POST voice/transient/export/:packageId/:commandId` (rate-limit census updated). The conversion is server-side only, and upsampling is not claimed as a quality gain.
- **The phone (Android module, behind `native.ts`).**
  - `fetchAudio(url, headers, part)` writes one file per part (`audio-NNN.m4a`).
  - Each AAC unit is placed at its part's start plus its own retimed time, each part with its own encoder delay. A part's trailing flush unit is dropped when less than half a unit is left before the next part. The parts must be one stream (rate, channels, `csd-0`), and audio must be monotonic. Every part is muxed to its end (`mux audio` otherwise), and each is deleted once muxed.
  - The engine returns FAILED `AUDIO` unless every part was muxed. Nothing is re-encoded.
- **The export audio port** (`replay-export/export-audio.ts`; the s7-01 contract keeps `/export` out of `original-audio`):
  - it asks with the clock's own TEXT paces under the caller's command id and polls until READY;
  - it refuses parts whose lengths are not the presentation end to end (`LENGTH_MISMATCH`);
  - it fetches each part natively with the bearer in a header, revalidates every part, and releases every part;
  - it has no log, no timer, no Replay route and no platform branch (pinned).

*Desktop verification (local, on `93439c24`):*
- `verify-migration-0206`: **9 / 9** on PostgreSQL 17 with all 206 migrations. It covers:
  - the catalogue, the ACL, one writer, census 36, and the gates closed;
  - the layout recomputed independently in JS;
  - the refusals: closed gate, PREVIEW_READY, PUBLISH, unauthorized, another person, a direct request, a live call, not CURRENT;
  - the gate revoked mid-job (FAILED SOURCE_UNAVAILABLE);
  - a 25-minute call cut into parts [1 200 000, 300 000] ms, and a gap call cut inside its silence.
- The dependent verifiers 0183 / 0185 / 0186 / 0194 / 0195 / 0196 re-run and exit 0 (declared re-anchors).
- Root node tests **3277 / 3277**.
- Mobile jest `replay-export` **29 / 29**: the port 5, and the engine's every-part-muxed test.
- Mobile `tsc` is clean, including with the proof harness.
- API `replay-media` jest **91 / 91**, with the export plan 7.
- **Kotlin JUnit** (`:qandeel-replay-export:testDebugUnitTest`, in the b9 build): **10 / 10**. The new case covers placement at a part's start, the half-unit tail rule, one stream, and one file per part.
- The encode cost of a 20-minute part at 48 kHz / 96 kb/s is about 10 s plus about 1.3 s of decode per track, against the 56 s cap.
- The full jest suite was not rerun (Q-direction).

*HONOR targeted proof (Q-5; ALI-NX1, Android 15, USB power; the proof package only; APK b9 `80fd6096…` from `93439c24`; synthetic):*
- **The input:** two parts cut from the β.2 tone track at 38 016 ms (594 × 64 ms, in the silence between the beeps at 36 s and 41 s), each encoded with the production arguments (`EXPORT_AUDIO`): 1 783 and 1 763 units. These are PC-made, not the server's own output, because `0206` is not hosted.

| Check | Result |
|---|---|
| Export with two audio parts | DONE: 2328 frames (1671 reused), 8.36 MB, H.264 Main@4.0, 720 × 1280, CFR 30, faststart; AAC-LC mono 48 kHz ~96 kb/s; wall **48.96 s**; MP4 `50001315…` |
| Decoded A/V sync | 15 / 15 onsets within ±1 ms (min −0.5, max 0, mean −0.07 ms). The −0.5 ms readings fall in part 0, a re-encode of the decoded source, not at the cut |
| Units muxed (payload hashes) | each part one contiguous run of its own units, in order: **1 782 / 1 783** and **1 762 / 1 763** (only each part's priming unit dropped); every MP4 unit accounted for; never re-encoded |
| The junction (± 64 ms of the cut) | no louder against the source than the codec's own noise elsewhere (max 0.0247 against 0.0354); decoded length within one unit of the presentation (+256 samples: the last part's end trim, as in β.2) |
| Files after DONE | the MP4 only; both parts deleted |
| Memory / heat | peak RSS (VmHWM) 328.5 MB; thermal status 0 before and after |

- **The checker** (`QANDEEL_REPORTS/…/cp-beta/tools/check-junction.mjs`) was calibrated first. The β.2 single-file MP4 against its source passes. The same MP4 against the two parts fails (`unitsAreTheParts: false`).
- Decoded PCM is not compared for equality. The decoder's noise substitution carries state from the first unit decoded: the β.2 MP4 against its own source differs for the first 8 s, then is exactly 0.

*NOT TESTED, stated plainly:*
- **iOS: NOT TESTED.** The writer is CP-β.4's (it cannot be built on this Windows host), and it goes to CP-γ under the portability constraint.
- **The server's own parts on a device:** `0206` is not hosted, so the phone muxed PC-made parts with the production arguments.
- **A dropped trailing flush unit on a device:** neither proof part needed one (JUnit covers the rule).
- **The native `finish` counts:** not logged by the harness. A DONE outcome implies them, because the engine refuses DONE unless `audioParts` equals the parts.

*Open:* CP-β.4 (iOS writer), then CP-γ.

*Unchanged:*
- every release blocker (`QAN-BL-INTEL-07`, `QAN-BL-VOICE-10`, `QAN-BL-MOB-06`, `QAN-BL-PRIV-06`, `QAN-BL-VIS-02`), deferred finding and scoped exception;
- COSMOS, CP2-A.1, INTEL-LIVE-01 and CALL-ATTR-01, none of them reopened.

Nothing was pushed, merged, hosted or deployed.

### 22.13 CP-β.3 ACCEPTED with binding conditions, and the conditions met; CP-β.4 — DELIVERED: the iOS writer behind the same interface (2026-11-29)

*The Product Owner's acceptance (2026-11-29, binding).* The CP-β.3 report and its HONOR proof are accepted for
continuation. Commits `93439c24` and `fe09a871` are preserved. The multipart audio is accepted under these conditions:
- no loss, duplication or artificial insertion of speech or silence;
- no audible discontinuity at a part boundary;
- no imposed maximum Replay or video duration;
- the absence of a suitable silence near the 20-minute limit can cause neither content loss nor an unjustified
  export failure, and that case is covered by the existing contract and unit tests, without restarting the device
  proof program.

The 48 kHz / AAC-LC / 96 kb/s mono specification and the direct mux without re-encoding are preserved. CP-β.4 is
authorized in the same task, branch and PR: the iOS native writer, on the shared, platform-neutral renderer and
export engine, with all platform behaviour isolated. iOS build and simulator verification are consolidated into
CP-γ, and the hosted audio integration and every untested case stay NOT TESTED until proven in an authorized
environment. Completed Android work is not reopened; no feasibility proof is repeated.

*The conditions, and how they are met (local commit `55494b80`, not pushed; no device proof restarted):*
- **The audible-cut gap, closed.** A cut on the grid alone, through sound, clicked: each part was encoded alone, so
  the unit next to the cut decoded against an encoder that had heard only silence there. On the desktop (ffmpeg
  9.0.2) that measured an SNR of 7.2 dB at the cut, against 32.1 dB for one continuous encode. Now each encoder runs
  on through the cut:
  - a later part also encodes 4 units (85.3 ms) before its start, stated in its edit list as encoder delay
    (`-output_ts_offset`, read back from the written file and refused otherwise); the phone's existing priming rule
    drops them;
  - an earlier part encodes 1 unit (21.3 ms) past its end, which the phone's existing half-unit rule drops;
  - `0206` F reads every run reaching into that encoded span, and the JOB row names the presentation's end.
  - The phone is unchanged. Measured: tail 1 + lead 4 gives 30.3 dB against 32.1 dB continuous; the codec's noise
    elsewhere is the bound.
- **The duration bound, removed.** The revalidation before the commit read each part's status. The parts expire 58
  minutes after they are made, so an export rendering for longer ended REVOKED: the artifact's lifetime had become
  a duration bound. The port now re-asks the same command, which is a pure read in `0206`. The source is re-checked
  first (404 if it is no longer authorized, FINALIZED or CURRENT, or the gate is closed), and nothing is made.
  The only numeric bounds left are resources: the storage gate (D-7), and the part index (`audio-000` …
  `audio-999`, that is 1 000 parts × 20 minutes ≈ 333 hours). That index is a file-naming bound, not a product
  limit, and is stated for the PO.
- **No content loss and no unjustified failure without silence.** A grid-only cut never fails and never loses: the
  overlap above makes it inaudible, and the parts end to end are the presentation, sample for sample.
- **Coverage, in the existing suites:**
  - the export-plan spec, including a property test (at every grid cut, the kept samples of the parts are the
    presentation exactly) and an edit-list reader spec;
  - `verify-migration-0206` **10 / 10**: E3/E4 (the grid-only 25-minute cut, read by both parts) and new E5 (the re-ask
    gives READY, gives EXPIRED after the lifetime, is refused once the source is not current, and makes nothing);
  - `prove-0196-media-worker` W13, with the shipped plan and mixer on the real ffmpeg, joined as the phone muxes:
    - the presentation is sample-exact;
    - the junction SNR is 27.7 dB against 26.9 dB elsewhere;
    - the same cut encoded cold measures 7.6 dB and fails the criterion;
  - a Kotlin JUnit case for the stated 5 120-sample delay (**11 / 11** in the CP-β.4 build, `36607282`);
  - the contract pins.
- **Local results:**
  - API `replay-media` jest 96 / 96;
  - mobile jest `replay-export` 29 / 29;
  - the worker proof 21 / 22 (W13 PASS). W01 fails only because this worktree's compiled `main.js` cannot load the
    `openai` module, which is not installed here; that is environmental.

*CP-β.4 — what changed (local commits `36607282` and `fcaf51bd`, not pushed):*
- **`modules/qandeel-replay-export/ios`**, a SwiftPM package (`Core/`, `Tests/`) and a pod (`Core/` + `Expo/`).
  `expo-module.config.json` adds `apple`, and `native.ts` loads the module on iOS too.
  - **The shared rules:** `AacPriming`, `ExportCapability`, `ExportWatch`, `ReplayExportFiles` and `AudioFetch` are the
    Kotlin rules, case for case, with the same numbers and the same reasons (pinned against each other).
  - **`Mp4`** reads a server part from its own sample tables. It yields every unit, the stated delay (the edit list's
    `media_time`: refused when absent, never guessed) and the AudioSpecificConfig, and it accepts AAC-LC only;
    anything else is refused. `Faststart` is Android's.
  - **`ReplayVideoWriter`:**
    - **video:** VideoToolbox H.264, hardware required and read back. Before iOS 17.4 the platform cannot say which
      encoder is hardware, so there is none: fail-closed, as Android before API 29. Main@4.0, VBR at the ceiling's
      average, the 10 s GOP, no reordering.
    - **frames:** the RGBA frames are copied into three fixed slots and converted to BGRA on the writer's own queue
      (`qrx-video`). B′0 encodes the same pixel buffer again.
    - **audio:** the server's AAC units are copied into AVAssetWriter's passthrough track, each placed at its part's
      start by the shared rules. Every part is muxed to its end and deleted once muxed.
    - **safeguards:** a watchdog queue of its own (heat, STALL 15 s), a stop released off the caller, and only a
      verified file kept (`framesOut == framesIn`), then faststarted. AVAssetWriter's own network optimisation is
      off.
  - **The Expo module** has the same functions and `onStop` event as Android. Its folder lives in Application
    Support, excluded from backup and read back. It is swept at start, and the thermal notification is forwarded. A
    discard cancels the fetch first and sweeps under its lock. Nothing is logged, and there is no gallery or share
    (CP2-B).
- **Unchanged and shared:** the frame plan, the worker renderer (its readback is RGBA_8888 premultiplied on both
  platforms) and the export engine. They still have no platform branch (pinned).
- **Tests (XCTest):**
  - `ReplayExportRulesTests` mirrors `ReplayExportPartsTest.kt`, and adds the parser on two fixtures made with the
    server's own ffmpeg flags (a 1 024 ms cut, delays 1 024 and 5 120; sha pinned).
    They are kept as base64 text (`fcaf51bd`): the S8B-06 CP3 rule ships no audio file under the app, and the call
    module set that precedent. The rule was kept as it is; the root suite caught the first, binary form.
  - `ReplayVideoWriterTests` runs the writer end to end with the real VideoToolbox and AVAssetWriter:
    - two parts muxed byte for byte at their starts (priming 6, tail 1, 96 units on one clock);
    - Main@4.0, faststart, every frame out;
    - a cancel, the heat and the refusals leave nothing.
  - Only these tests lift the hardware requirement (a runner has none). The module never does (pinned).
- **CI:**
  - `s8b-07-replay-export-native-tests.yml` gains `swift-host` (`swift test`) and `swift-ios-simulator`
    (`xcodebuild test`), the same shape as the call module's;
  - Mobile CI's `build-ios` now compiles this pod;
  - the iOS World gate classifies the module's Swift as RUN.
- **PROPOSED for the PO** (iOS only, new):
  - **the heat mapping:** ProcessInfo nominal / fair / serious / critical map to 0 / 1 / 3 / 4 on the shared scale, so
    serious stops a running export, and an unknown state counts as the most severe;
  - **the memory fact:** the process's own headroom, `os_proc_available_memory` (iOS has no low-memory flag to
    read), against the same 512 MiB;
  - **fail-closed below iOS 17.4.**

*Verification (local, on `36607282` + `fcaf51bd`):*
- The CP2-A.2 contract passes **12 / 12**: a new CP-β.4 test, and one declared re-anchor (the platforms are now
  android + apple). Five in-place negatives were each caught, and each file was restored by hash: the module lifting
  the hardware requirement, a log line, a file kept with frames missing, serious heat no longer stopping the export,
  and a platform branch in the shared engine.
- Root node tests **1 910 / 1 921 on `36607282`: the 11 failures were one S8B-06 CP3 test ("no audio file") and the ten forward-safety scenarios that mirror it, all caused by the binary fixtures; on `fcaf51bd` the S8B-06 CP3 and CP2-A.2 contracts pass 20 / 20 and forward-safety 35 / 35**.
- Mobile jest `replay-export` **29 / 29**; mobile `tsc` is clean.
- Kotlin JUnit **11 / 11**.
- The full jest suite was not rerun (Q-direction).

*NOT TESTED, stated plainly:*
- **iOS, all of it: NOT TESTED.** This Windows host has no Swift toolchain, so no Swift in CP-β.4 has been compiled
  or run. `swift test`, `xcodebuild test`, the app's iOS build and real simulator interaction are CP-γ's consolidated
  CI and simulator verification. Every iOS parity, typography, memory, cancellation and encoding validation stays
  mandatory there.
- **An iPhone:** its hardware encoder, speed, memory, heat and audible sync are NOT TESTED until proven in an
  authorized environment.
- **The hosted `0206` audio integration** (`0206` is not hosted), **the server's own parts on a device**, **a dropped
  trailing flush unit on a device** and **a lead-delay part on a device** (JUnit and XCTest cover the rules).

*Open:* CP-γ: consolidated CI review, iOS build and simulator verification, and the remaining CP-γ scope; then CP2-B.

*Unchanged:*
- every release blocker (`QAN-BL-INTEL-07`, `QAN-BL-VOICE-10`, `QAN-BL-MOB-06`, `QAN-BL-PRIV-06`, `QAN-BL-VIS-02`),
  privacy gate, deferred finding and previously approved exception;
- COSMOS, CP2-A.1, INTEL-LIVE-01 and CALL-ATTR-01, none of them reopened.

Nothing was pushed, merged, hosted or deployed.

### 22.14 CP-γ — AUTHORIZED 2026-11-29: the consolidated CI validation on Draft PR #419, iOS proven on the macOS host and the iOS simulator, and the remaining HONOR proof (2026-11-29 – 2026-11-30)

*The Product Owner's direction (2026-11-29, "PO ACCEPTANCE — CP-β / AUTHORIZE CP-γ", binding).* The CP-β.3 acceptance
corrections and the CP-β.4 implementation are accepted for progression to CP-γ. Approved:
- the iOS thermal-state mapping and fail-closed handling;
- the provisional 512 MiB available-memory threshold;
- iOS 17.4 as the minimum for the hardware-verified video export only, not for the app;
- the multipart audio corrections, the source-based revalidation and the seamless junction handling.

Part naming must impose no artificial duration limit (a trivial correction only; the multipart architecture is not
redesigned). Pushing the branch and one Draft PR are authorized for the consolidated GitHub CI. Every mandatory gate
runs: API, Mobile, Android native, Swift, iOS native and the relevant iOS simulator gates. Hardware-only production
requirements are never weakened for a simulator PASS. Simulator functional evidence is kept apart from iPhone hardware
evidence. W01 and the Jest timeouts are verified through CI. Valid HONOR evidence is reused, and no successful
feasibility experiment or unnecessary local full suite is repeated. No new task, research branch or contract cycle.
Merge and production deployment are not authorized.

*The PO's mid-course direction (2026-11-29, "Bound the remaining iOS diagnosis").* Before another speculative
correction, isolate AVAssetWriter's AAC passthrough behaviour in a minimal diagnostic on the existing fixtures: the
source format description, the sample-buffer timing, the trim attachments and the resulting sample tables. Do not
weaken synchronization, byte-level audio integrity, hardware-only production or the acceptance criteria. Do not
reopen Android, the shared renderer or the server's audio preparation. Present evidence before any architectural
change. The diagnosis below was run exactly so; no architectural change was needed.

*What changed (Draft PR #419, branch `replay/s8b-07-cp2a2-continuous-video`, head `744ed62b`):*
- **Part naming, no duration limit (`44999211`).** A part index is any `part >= 0` on both platforms (`audio-1000.m4a`
  and `audio-123456.m4a` are named; −1 is refused), and `0206` checks `cardinality(part_ends_ms) >= 1`. The
  `audio-000` … `audio-999` naming bound stated in §22.13 is gone; the only bounds left are resources.
- **Android: a lead part's delay read from its own edit list (`a95d5e47`).** HONOR found it (below): Android's
  MediaExtractor states `encoder-delay` for an edit at 1 024 but states none for the accepted 4-unit lead (an edit at
  5 120), so every multipart export failed closed at its start. `AacEditList` reads the delay from the part's own
  `elst` only when the extractor states none, and only for exactly one sound track with one edit at the normal rate on
  the sample rate's timescale; otherwise it is still refused. JUnit 14 / 14 (`AacEditListTest` 3, the parts 11).
- **API: a date time bomb in a fixture (`a3b1e081`).** The `voice-media.spec` fixture's `retention_expires_at` was
  2026-11-29T10:00Z: the spec failed from that hour, on `main` too. It is moved to 2099. Because API CI runs its Jest
  step before W01 and `verify-0206`, it had hidden both.
- **iOS: the server's AAC muxed exactly (`ac59b96d`, `744ed62b`).** On the macOS host and the iOS simulator alike,
  AVAssetWriter's passthrough padded the track: 99 units for 97, the first kept unit repeated, an edit at 960 instead
  of the server's 1 024. That is about 44 ms of offset, which the sync requirement does not allow. Neither a zero trim
  (`5384d1f9`) nor the server's priming unit carried as a pre-roll with a positive trim (`ac59b96d`) stopped it.
  - **The bounded diagnosis** (rounds 4–6, one temporary test-only file, now removed):
    - Round 4, eight ways of writing part 0: Apple's own passthrough copy of the server's file was written exactly
      (edit 1 024, 50 units, the `sgpd` / `sbgp` roll group). Every hand-made variant was padded the same way: a
      negative-time or a zero-based trim, no propagation, a session before 0, `.mov`, no priming, no silence fill.
    - Round 5: the format descriptions are equal. What differs is the buffers' attachments: AVFoundation's reading of
      the server's file states `GradualDecoderRefresh` = 1, authoritative (AAC's one-unit pre-roll), beside the trim.
    - Round 6, hand-made buffers carrying that statement on the production layout (part 0's priming unit at −1 024 with
      a trim of 1 024; part 1's units 5–52 from 49 × 1 024): edit 1 024, 97 units byte for byte in order, media times
      k × 1 024, the roll group. Buffers placed at 0 instead of −1 024 gave an empty edit, so the production timing is
      the right one.
  - **The correction (`744ed62b`):** `audioSample` states the one-unit pre-roll on every unit. Nothing else changes:
    the units, their places, the trim, the parts and the junction are as approved, and the audio is never decoded or
    re-encoded (pinned).
- **iOS simulator: a test-only encoder warm-up (`acb5b2a9`).** In the first two rounds only the first writer test
  stalled (the simulator's first VideoToolbox session in a fresh test process). One warm-up encode per test process now
  runs before the tests, and its time and outcome are logged (0.6 – 8.5 s on the simulator, 0.8 s on the host). The
  writer's 15 s STALL bound and the hardware-only rule are unchanged. Only the writer tests lift hardware-only (a
  runner has no hardware encoder); the module never does (pinned).
- **Mobile Jest: the player's play tests hold the display frames (`8f1ffb68`).** Mobile CI found
  `replay-player.test.tsx` timing out at 60 s in "play steps at the declared pace", and the seven tests after it failed
  in its wake (8 failed / 4 124). While a Replay plays, the world redraws on every display frame; on a loaded runner a
  redraw outlasts the frame, so `act()` never drains. With every core busy, `main`'s own code hangs the same test the
  same way (an in-place checkout of `3a6384b7`'s `apps/mobile/src`, restored, status clean), so this is the CP-β
  report's local timeout, now explained. The two play tests hold `requestAnimationFrame` (the idiom of
  `conversation/__tests__/surface.test.tsx`), restored in `finally`. Under the same load: before, 8 failed / 12 and 1
  failed / 26 (30 s); after, 45 / 45 across both files and `s7-04-replay-player`. No assertion is removed or loosened.

*HONOR (the PO's phone, Android, APK `a95d5e47`; inputs and evidence outside the repository):*
- **The finding.** A cut through sound (38 016 ms) with the corrected lead part: the export refused at its start
  ("the audio states no encoder delay"). Isolation runs located it: the earlier control and a new tail part passed,
  and the new lead part alone failed. That is the MediaExtractor fact above.
- **After the correction:** DONE in 50.4 s, 2 328 frames. Sync 15 / 15 (−0.5 – 0 ms). The units are exactly the
  parts: part 0 1 784 units, priming 1 and tail 1 dropped, 1 782 muxed; part 1 1 767 units, priming and lead 5
  dropped, 1 762 muxed. The length, the units and the junction all pass. Junction vs the parts: max difference
  0.0203; vs the source: 0.0286 (codec noise). VmHWM 328 MB, heat 0, and only the MP4 left.
- **Reused, not repeated:** every earlier HONOR proof (CP-β.2, CP-β.3). Nothing Android or shared changed after
  `a95d5e47`, only iOS, tests and the API fixture, so this proof stands for the head.

*CI on head `744ed62b` (every mandatory gate GREEN):*
- **S8B-07 Replay export native tests** `46294106100`: Kotlin JUnit; `swift test` on the macOS host **21 / 21**;
  `xcodebuild test` on the iOS simulator **21 / 21** (the two-part mux exact, Main@4.0, faststart, every frame out; a
  cancel, the heat and the refusals leave nothing).
- **API CI** `46294106074`: SUCCESS. W01 (the media worker proof) passes in CI: its local failure was environmental
  (`openai` not installed in that worktree), as classified in §22.13. `verify-0206` passes against real PostgreSQL. The
  Jest step passes since `a3b1e081`.
- **Mobile CI** `46294106157`: SUCCESS. Jest **4 132 / 4 132** (333 suites); the Android Release APK and the iOS Release
  simulator app built (the new pod compiles); both boot smokes passed.
- **iOS World gate** `46294106094`: SUCCESS (iPhone 17 en, iPhone 17 ar, the small iPhone en).
- **iOS Replay gate** `46294106064`, attempt 2: SUCCESS on all three phones, every case PASS but IOS-NATIVE-AUDIO (NOT
  TESTED by construction). Attempt 1: iPhone 17 en C-SEEK-PLAYING NOT TESTED by the gate's own rule (the touches came
  late); the same case passed on the other two phones.
- **iOS Targeted Gate (live call)** `46294106077`, attempt 2: SUCCESS, ITG-01 – ITG-09 PASS; ITG-03 PASS AFTER RECOVERY
  (4005 OVERLOADED, the class already recorded). Attempt 1: ITG-02 FAIL (the start ran, the server held no ACTIVE call)
  on a runner at load 114 – 180 with 197 MB free. This branch changes nothing on the call path.
  - The gate's separate UI-touch checks (not functional evidence): UT-1 FAIL, UT-2 and UT-3 NOT TESTED. This is the
    class CALL-ATTR-01 recorded and kept.
- **The reruns:** only the failed jobs of the two gates, once, with no code change; both are classified
  INFRASTRUCTURE (runner load / touch timing).

*Simulator evidence and iPhone evidence, kept apart:*
- **Simulator functional evidence (PROVEN):** the iOS writer end to end on VideoToolbox and AVAssetWriter, with
  hardware-only lifted in the writer tests alone; the app's iOS build with the new pod; the Replay, World and live-call
  gates with real simulator interaction.
- **iPhone hardware evidence: NOT TESTED.** That covers a hardware H.264 encoder read back, the opening speed, memory,
  heat, visual parity and the audible sync on an iPhone. The production rules are unchanged: hardware only, fail-closed
  below iOS 17.4, the 512 MiB threshold, the heat stop and Live Voice priority.

*Verification (local):* the CP2-A.2 contract **15 / 15**; mobile `tsc` clean; the task-closure governance contract
**25 / 25**; the 16 record and locator contracts **295 / 295**.

*NOT TESTED, stated plainly:*
- an iPhone (above);
- the hosted `0206` audio integration (`0206` is not hosted);
- the native iOS audio in the app (IOS-NATIVE-AUDIO, by construction).

*Unchanged:*
- every release blocker (`QAN-BL-INTEL-07`, `QAN-BL-VOICE-10`, `QAN-BL-MOB-06`, `QAN-BL-PRIV-06`, `QAN-BL-VIS-02`),
  privacy gate, deferred finding and approved exception;
- COSMOS, CP2-A.1, INTEL-LIVE-01 and CALL-ATTR-01, none of them reopened;
- no surface imports `replay-export`; the gallery and share are CP2-B.

*Open:* the PO's review of the CP-γ results; the closure of CP2-A.2 (BG-08 / BG-09) is the PO's decision. Then CP2-B.

Pushed to the Draft PR only. Nothing was merged, hosted or deployed.

### 22.15 Merge and closure (2026-11-30): CP2-A.2 CLOSED / MERGED through PR #419 as `06c6398b`, with the PO's scoped exception

*Recorded by CP2-B (control F; CL-03), in CP2-B's change, as the merge commit's message asked: "BG-08/09 closure
documentation to reconcile within next authorized change without standalone documentation push".*

- **Merged:** PR #419, merge head `4e768cba`, as `06c6398b` on `main` (2026-11-30), on the Product Owner's explicit
  authorization with a scoped exception. No deployment; no gate was opened.
- **Acceptance rests on the executable head `744ed62b`** (§22.14): all six workflows passed. The native tests ran as
  `46294106100`, API CI as `46294106074`, Mobile CI as `46294106157`, the World gate as `46294106094`, the Replay gate
  as `46294106064` and the Targeted gate as `46294106077`.
  - The Replay and Targeted gates passed after one rerun of their failed jobs, with no code change.
  - ITG-03 is PASS AFTER RECOVERY (4005 OVERLOADED, unresolved). UT-1 FAIL; UT-2 and UT-3 NOT TESTED.
- **The scoped exception:** the merge head `4e768cba` differs from `744ed62b` in four documentation files only. On it, API,
  Mobile, World, Kotlin and macOS Swift passed. The iOS native simulator run `46340287684` (job `141590074535`) failed at
  frame 5 / 62 with a slot timeout after a 9.9 s warm-up.
  - It is classified as intermittent simulator / infrastructure evidence, not a proven product regression.
  - The PO accepted this specific failure, and merging without waiting for Replay `46340287545` and Targeted
    `46340287698`. Any later genuine regression stays actionable.
- **NOT TESTED, kept:** physical iPhone hardware, performance, visual fidelity, audible sync, and native in-app audio; the
  hosted `0206` and the hosted parts on a device. **The MP4 metadata correction was owned by CP2-B:** see the dated
  correction in §22.4 and §23.3.
- **Preserved:** every release blocker, privacy gate, hardware-only constraint and Live Voice priority.
- **BG-08:** reconciled in the Backlog's change log under "S8B-07 CP2-A.2". No item is admitted and none is closed.
  `QAN-BL-VIS-02` stays `OPEN — UNASSIGNED`: its delivered-video conditions are CP2-B's (§23.9).
- **BG-09:** CP2-A.2 is **CLOSED / MERGED**. S8B-07 is not closed.

## 23. S8B-07 CP2-B — Save, Share and Publish the Finished Replay Video (IMPLEMENTED ON DRAFT PR #420, 2026-11-30; NOT CLOSED, NOT MERGED; device evidence NOT TESTED)

**Slice:** `S8B-07 CP2-B — IMPLEMENTED / READY FOR PO REVIEW — NOT MERGED — NOT CLOSED`. One branch,
`replay/s8b-07-cp2b-distribution`, and one Draft PR, #420. Migration `0207` is not hosted. Nothing is deployed, and no
production gate is opened: `REPLAY_AUDIO_DISTRIBUTION` stays DISABLED, and I-06C refuses. §23.13 records the Product
Owner's R2 decisions and G-1 (later the same day); where it differs from §23.2 – §23.12, it binds, and the earlier text
is kept as written.

### 23.1 Authority

- **The contract:** `S8B-07 CP2-B` v0.2 FINAL, with its binding annex §16, controls A – F (the PO's "FINAL EXECUTION
  AUTHORIZATION", 2026-11-30). It is kept outside the repository in
  `QANDEEL_REPORTS/S8B-07/CP2-B/S8B-07_CP2-B_EXECUTION_PLAN_AR.md`. Where the annex differs from the body, the annex binds.
- **Authorized:** CP2-B only. **Not authorized:** merge (only an explicit «ادمج»), production deployment, hosting, paid
  resources, or opening any production gate.
- **The PO's order of 2026-11-30, mid-task:** the authorization's mandatory shutdown step is cancelled, and the GitHub
  failures are to be reviewed (§23.10).

### 23.2 What CP2-B delivers

**CP-1: the server (`0207`, the Replay Media Service, the media worker).**
- **Migration `0207_s8b_07_replay_distribution_delivery_v1`** (one for the task).
  - The export's audio fingerprints, stamped by the worker under its lease. Completing a `REPLAY_EXPORT` part without
    one is refused.
  - Two deadlines, each moving only earlier (control B):
    - `valid_until = least(created + 6 h, first release + 1 h)`;
    - `deliver_until = first release + 1 h`.
  - The check before every delivery (P-1).
  - The delivery evidence: the four words `SAVED_TO_DEVICE`, `SHARE_COMPLETED`, `HANDED_TO_SHARE_SHEET` and the
    server's own `PUBLISHED`. It is idempotent, and nothing else is stored.
  - The public upload, its attempts and its commit. The public media, its erasure ledger, and the sweep.
  - The ACCT-03 coverage of every new relation.
  - Fifteen `voice_private` internals, executable by no role.
- **The Replay Media Service.** Its routes:
  - the destinations;
  - the check;
  - the evidence;
  - PUBLISH, as reserve, the one PUT of the content, status, commit, cancel and withdraw;
  - the public read, `video/mp4` with ranges.
  
  The bearer travels in a header, never in a URL. No answer carries a storage key or a URL. Nothing is logged.
- **Control B, the proxied checked upload (a declared deviation from §7):** there is no signed PUT. The phone streams the
  sanitized file to the Replay Media Service. In the same pass, the service checks it and writes it once, under
  `replay-public/<attempt>`, a key no client knows.
  - The key is ledgered before its first byte and held while the lease lives (60 s, renewed every 20 s).
  - There is no attempt after `VERIFIED`, and an attempt id is never reused. No key is claimed for erasure until
    120 s after its hold ends.
  - What is checked:
    - the size and `sha256`;
    - the structure and faststart;
    - sanitization V1;
    - H.264 Main@4.0 at 720 × 1280, 30 fps, with frames = the presentation + 60;
    - AAC-LC at 48 kHz mono, its ASC, and 1 024-sample units;
    - the sample tables inside `mdat`, without overlap;
    - each part's audio against its fingerprint.
- **The fingerprint (P-4(a)), on the presentation clock, from the file as encoded:** each part's kept units are counted
  and digested; its ASC is digested; and part 1's priming is digested. The server accepts `P ∈ {0, 1}`: Android writes
  none, and iOS writes one unit of priming, which is carried and trimmed. Any difference is `AUDIO_MISMATCH`.
- **PUBLISH (the annex's correction to §7):** in I-06C a PUBLISH package goes straight to
  `PUBLIC_PUBLICATION_COMMITTED`.
  1. The media is attached first, to a prepared PUBLISH package.
  2. The publication is then committed through I-06C itself.
  3. The media is served only when three things hold:
     - `resolve_public_replay_artifact_v1` returns a row for the viewer;
     - the publication stands;
     - the object is `ATTACHED`.
  4. This is checked again on every range, and every 5 s while streaming.
  
  The sweep runs every 10 s:
  - it writes `PUBLISHED` at its first sight of a standing publication;
  - it withdraws for `PUBLICATION_ENDED`, or for `NOT_PUBLISHED` an hour after attachment;
  - it makes the erasure due, then proves it with `DELETE → HEAD 404`.
- **Control D (Live Voice priority):** public keys have an operation ceiling of their own (2). Begin, the attempt and the
  commit are refused during a live call. The heartbeat is refused the moment a call starts, so the stream stops and
  the attempt is `INTERRUPTED`.

**CP-1: the phones' sanitization.**
- **`QANDEEL_REPLAY_EXPORT_SANITIZATION_V1`** runs in place after faststart, before the file is kept, on Android
  (`ExportSanitizer.kt`) and on iOS (`ExportSanitizer.swift`). The server's reference is `export-sanitization.ts`, with
  the same rules, the same refusal words and one shared dirty fixture.
  - It zeroes the times and replaces the handler names. It sets the language to `und` and frees `udta` / `meta` and
    every other metadata box. Every top-level `free` is zero.
  - **It never re-encodes.** The file keeps its size, and every byte from `mdat` on is untouched.
  - It refuses rather than guessing: `moov` after `mdat`, an unknown box in the sample table (each named by its type
    only), or a `moov` over 16 MiB.
  - A refusal deletes the export and keeps nothing.
- **The working copy:** the committed MP4 and its `.sanitized` marker (`CONTRACT_ID`, synced). A file without the marker
  is never delivered, and a discard deletes both. The writer's result now also states `sanitizeMs`, `sanitizedBoxes`
  and `moovBytes`.

**CP-2: the phones' delivery, from the one working copy (no re-render).**
- **Android:**
  - the Gallery, through MediaStore `Movies/QANDEEL` on API 29+, with no permission. The copy has an opaque name
    (`QANDEEL_` and 8 hex) and is `IS_PENDING` until written; a pending row is deleted on cancel or failure;
  - the share: `ACTION_SEND` and `createChooser` through a `FileProvider`, as a temporary read grant (authority
    `${applicationId}.qandeel.replayexport`, only `no_backup/replay-export/`). Its word is `HANDED_TO_SHARE_SHEET`;
  - the upload: a fixed-length PUT with progress and a 64 KiB answer cap, https or loopback only.
  
  The module adds `workingCopy`, `saveToLibrary`, `share`, `upload`, `cancelDelivery` and `discardWorkingCopy`, the
  event `onUploadProgress`, and a delivery executor of its own.
- **iOS:**
  - Photos, through `PHPhotoLibrary.requestAuthorization(for: .addOnly)` and `PHAssetCreationRequest` with an opaque
    `originalFilename`;
  - the share: `UIActivityViewController`, whose completion is the word `SHARE_COMPLETED`, or nothing on cancel;
  - the upload: `URLSession`'s `uploadTask(fromFile:)`, with no redirect.
  
  The pod adds `Photos` and `CryptoKit`. `app.json` gains `NSPhotoLibraryAddUsageDescription`.
- **JS (`apps/mobile/src/replay-distribution/`):**
  - the client, with exact decoders (an unknown or extra key is refused);
  - the evidence queue, with ids and words only and backoff from 5 s to 30 min, which gives up after 24 h and is never
    shown;
  - the controller;
  - the one sheet after DONE, built from QANDEEL's existing components;
  - the `expo-video` preview.
  
  `expo-video ~57.0.3` is the one new dependency (P-7), pinned in the toolchain contract.
- **The controller (P-1, control C):**
  - **The deadline** is `least(DONE + 1 h, asked-at + the server's deliverableForMs)`. It runs on the monotonic clock
    and only ever moves earlier. A retry or a later answer never extends it.
  - **Every delivery** is checked by the server first. `SOURCE_UNAVAILABLE` deletes the copy.
  - **At the deadline,** a running save is cancelled at its nearest safe point. A copy handed to Android's chooser is
    kept for at most `SHARE_GRACE_MS` (10 min) past the deadline, then deleted.
  - **PUBLISH:**
    1. the explicit confirmation;
    2. the check;
    3. the copy's facts;
    4. reserve, under ONE command, reused on resume (`UPLOAD_RESUMES` = 2);
    5. the native PUT;
    6. the commit, which answers `COMMITTED` or `ALREADY_COMMITTED`.
    
    A live call cancels a running upload, and no publish starts during one.

### 23.3 The dated correction (CL-02)

§22.4's row "The device-written MP4 carries no metadata" was wrong, and is corrected in place with a dated note. Android's
MediaMuxer and iOS's AVAssetWriter both write creation and modification times, handler names and a language. AVAssetWriter
also writes `chrm` inside `avc1`. CP2-B's sanitization removes or neutralizes all of it (§23.2).

### 23.4 Declared deviations and decisions for the PO's review

1. **`avc1/chrm` is kept at exactly 10 bytes** (PROPOSED). AVAssetWriter writes it in every iOS export *(CORRECTED
   2026-11-30, §23.18: on the macOS host; the iOS simulator's writes none. It is allowed, not required)*. It is a decoder
   colour parameter with no metadata, so it is allow-listed at its exact size in all three sanitizers. Any other size is
   `UNKNOWN_BOX`. Stripping it would change the sample description that the decoder reads. Found in CI by the writer tests
   on AVAssetWriter's real output.
2. **Android below API 29 offers no save** (`UNAVAILABLE`). P-7 allowed `WRITE_EXTERNAL_STORAGE` with
   `maxSdkVersion="28"`. It is not declared, because no working copy can exist there: CP2-A.2's hardware-only export is
   fail-closed below API 29 (`ReplayVideoEncoder.kt`). This is stricter than P-7, and it asks for no permission.
3. **The fingerprint's preroll digest** covers every priming unit of part 1, where the contract named the last one. With
   AAC's 1 024-sample delay there is one unit, so the two are the same.
4. **The fingerprint is not deleted at commit** (annex B binds over P-4(a)). The sweep deletes it past both deadlines. A
   commit retried after success answers the same object without it.
5. **Control B's proxied upload** replaces §7's signed PUT, as the annex declares.
6. **The sheet is not mounted in the product.** No product surface starts an export (CP2-A.2's rule, kept), so nothing
   opens the sheet yet. It is proven by its tests. A product entry is a later, separately authorized step, recorded in
   the Backlog's change log; it is not an item while the PO decides its form. *(Superseded, §23.13: the PO chose the
   form — «إنشاء فيديو» in the player bar — and ordered it wired end to end; CP2-A.2's rule is re-anchored to exactly it.)*
7. **The Copy Gate is not closed (AC-23).** Every row of `copy.ts` is PROPOSED, except two reused verbatim from the closed
   S7-02 gate. This includes the iOS Photos purpose: «يحفظ قنديل في الصور الفيديو الذي يُطلب حفظه فقط.» / "Qandeel saves
   to Photos only the video you ask it to save." *(Superseded, §23.13: the Copy Gate is CLOSED, 26 rows APPROVED.)*

### 23.5 Declared re-anchors (each stated in the PR body)

- **The migration order and the census:** 0207 follows 0206 in verifiers `0183`, `0185`, `0186` and `0194` – `0196`, in
  `0206`'s order, and in the S8B-05 and S7-04 contracts. `0183`'s census declares the fifteen new `voice_private`
  internals, which `verify-migration-0207` proves.
- **CP2-A.2's contract, on the pins that waited for CP2-B:**
  - the delivery code may name the export module's types only, and never starts an export. Every other shipped surface
    still names nothing of it;
  - a discard also deletes the marker;
  - `Events("onStop", "onUploadProgress")`;
  - the gallery and share are confined to `ReplayDelivery.kt` and the iOS module. Shared external storage, the
    document directory and the legacy save stay forbidden everywhere.
- **The toolchain contract:** the `expo-video` pin. **The introduction-photo verifier:** `NSCameraUsageDescription` is
  still absent, and the add-only Photos purpose is CP2-B's.
- **The Swift writer test:** the committed MP4 and its marker are the two files left.

### 23.6 Acceptance (AC-01 … AC-24)

| AC | State | Evidence |
| --- | --- | --- |
| AC-01 three destinations from one export, no re-render | PASS in tests; **NOT TESTED on HONOR / the simulator UI** | controller tests (save, share, publish from one working copy) |
| AC-02 the check before every delivery, every refusal | PASS | `0207` E1; controller "a refusal delivers nothing" |
| AC-03 the copy's deadline, never extended | PASS | controller deadline tests (injected clock) |
| AC-04 the sweep: crash, partial, unmarked | PASS (unit) / **NOT TESTED on device (H-9)** | the native sweep and marker; Kotlin and Swift tests |
| AC-05 the four words, no forbidden field, idempotent, invisible failure | PASS | `0207` E1; evidence-queue tests |
| AC-06 sanitization V1 passes the HONOR and simulator files; an unknown `stbl` box is refused | PASS on AVAssetWriter's real writer file (the writer tests, §23.10), on a real HONOR export file with the server's reference rewrite (§23.11), and on the shared fixture on all three implementations. **The Kotlin sanitizer running on HONOR: NOT TESTED** (byte-identical to the reference by the parity fixture) | the writer tests; the fixture parity; §23.11 |
| AC-07 `mdat` and timing identical; a full decode | PASS on the HONOR export: `mdat` unchanged (8 355 303 bytes), and ffmpeg's frame checksums of the full decode identical before and after (2 328 video frames, 3 544 audio units, the same pts / dts) | §23.11 |
| AC-08 the SEI scan | PASS on the HONOR encoder's output: no SEI (NAL type 6) in 2 328 frames. **VideoToolbox (iOS) output: NOT TESTED** | §23.11 |
| AC-09 sanitization time and memory, off the UI thread | off the UI thread by construction (the writer's `finish`). The reference rewrite of the HONOR file takes 0.40 ms on this PC and touches only `moov`. **The time and memory on the phone: NOT TESTED** | the result's `sanitizeMs`; §23.11 |
| AC-10 the fingerprint matches the HONOR and simulator files, P = 0 and P = 1 | PASS for P = 0 on the HONOR export (two parts, a cut through sound; the check accepts it in every chunking, and refuses its unsanitized original with `PUBLISH_SANITIZATION`), and for P = 0 and P = 1 on fixtures. **The iOS simulator's file: NOT TESTED** | `export-distribution-check.spec.ts`; §23.11 |
| AC-11 one changed byte, a missing or extra unit, another ASC ⇒ `AUDIO_MISMATCH` | PASS | the same spec |
| AC-12 a part without a fingerprint cannot complete | PASS | `0207` F1 |
| AC-13 `valid_until` never later; erased after it | PASS | `0207` F2 |
| AC-14 every upload state on real PostgreSQL | PASS | `0207` U1, U2 (run `46355771970`) |
| AC-15 nothing public before commit; withdrawal immediate | PASS | `0207` P1; the delivery service spec |
| AC-16 every refused, abandoned or withdrawn object erased, `DELETE → HEAD 404` | PASS (service and ledger) | `0207` U2, P1; the worker's reaper spec |
| AC-17 the source's end does not remove the published video | PASS | `0207` P1 |
| AC-18 a live call cancels the upload; `begin` refused during one | PASS | the delivery service spec (control D); controller test; `0207` U1 |
| AC-19 ACCT-03 (§9) | PASS | `0207` A1 |
| AC-20 D-07 end to end; the production seam bodies unchanged | PASS | `0207` P1 and its static check |
| AC-21 the descriptor's V2 extension exact; V1 unchanged | PASS | `0207` |
| AC-22 the minimum permissions | PASS (static: manifest and plist) | the CP2-A.2 contract (re-anchored), the photo verifier |
| AC-23 the Copy Gate closed | **CLOSED** (§23.13): 26 rows APPROVED by the PO, R2; earlier: OPEN, PROPOSED | `copy.ts`; its test pins every row |
| AC-24 the HONOR session H-1 … H-12 and the iOS simulator | **NOT TESTED** | no HONOR attached to this host during CP2-B (`adb devices` empty); no simulator UI flow, because no product entry. *(§23.13: the product entry now exists; the one HONOR session and the focused iOS simulator proof are still to come.)* |

### 23.7 Closure criteria (CL-01 … CL-08)

| CL | State |
| --- | --- |
| CL-01 every mandatory GitHub gate green on the candidate head | §23.10 |
| CL-02 this section, its banner, the dated correction | DONE (this change) |
| CL-03 CP2-A.2's BG-08 / BG-09 | DONE (§22.15; the Backlog) |
| CL-04 the Backlog | DONE: the ACCT-03 progress note; VIS-02 OPEN with its missing parts; `QAN-BL-REPLAY-PUB-01` and `QAN-BL-REPLAY-LIM-01` admitted; PRIV-06, INTEL-07, VOICE-10 and MOB-06 unchanged |
| CL-05 the locators and the Roadmap | DONE (this change) |
| CL-06 `npm run test:task-closure-governance-contract` | §23.10 |
| CL-07 S8B-07 not closed | KEPT: CP3 (Shared Voice Notes) stays S8B-07's, not started |
| CL-08 no merge without «ادمج», no deployment, no hosting | KEPT |

### 23.8 Public World (control E)

- **No redesign.** Publishing and a second user's viewing are proven on the local path: D-07 in `verify-migration-0207`
  P1 (prepare, approve, export, verify, attach, publish, serve, withdraw), and the service's public read.
- **The in-app audience binding is not implemented.** I-06C's PUBLISH path is `auth.uid()`, and no application role owns
  it, so there is no product caller. This is admitted as `QAN-BL-REPLAY-PUB-01`, a pre-production requirement with an
  owner and a close condition, and it is in the Project Map. An upload's success alone is not completion.

### 23.9 `QAN-BL-VIS-02` (P-9): stays OPEN

- **V-a:** reusable from CP-β.2 (b7: 0 px, 14 / 14) only if no shared or Android renderer file changed since `a95d5e47`.
  CP2-B changes no renderer file. Since `a95d5e47`, `replay-cosmos` and `cosmos` are unchanged; in `replay-export`, CP2-B
  changes only the audio answer's `setId` and the native types. Whether V-a is reused is the PO's decision.
- **V-b** (the delivered, sanitized Gallery file against the in-app Replay at 7 instants, SSIM(Y) ≥ 0.95): **NOT TESTED**.
- **V-c** (the delivered file's sync, 15 / 15 within ±1 ms): **NOT TESTED**.
- **V-d** (`sha256(mdat)` before = after, timing tables identical): PASS on a real HONOR export with the reference rewrite
  (§23.11: `mdat` unchanged; the full decode's frame checksums and timestamps identical), and on the shared fixture on all
  three implementations. **The rewrite by the Kotlin sanitizer on the phone, on a Gallery copy: NOT TESTED.**
- **iPhone hardware:** NOT TESTED; it stays under the pre-production hardware requirement.

VIS-02 therefore stays `OPEN — UNASSIGNED`, its missing parts named in the Backlog.

### 23.10 Verification

*Local:*
- mobile Jest: the distribution tests 14 / 14, and with `replay-export` and `introductions` 68 / 68;
- the CP2-A.2 contract 15 / 15;
- the fast mobile gate's node contracts, all passing but one. The exception is `qan-inf-03`'s `expo install --check`,
  which fails locally only because the shared local `node_modules` lacks `expo-video`; CI installs it.

*GitHub, focused database verification:*
- `verify-migration-0207`: run `46355771970` (F1, F2, E1, U1, U2, P1, A1) and, after the correction below, run
  `46365337244`. Both **SUCCESS**.
- `verify-migration-0196`: run `46365042437`, **SUCCESS**.

*The failures reviewed at the PO's order (2026-11-30), with their fixes:*
- the macOS host's writer test expected only the MP4; it now expects the MP4 and its marker (`0bc00b2b`);
- the fast gate's toolchain contract lacked the `expo-video` pin (`0bc00b2b`);
- on `0bc00b2b`, the fast gate's CP2-A.2 contract held pins written for "until CP2-B", re-anchored and declared (§23.5,
  `3c37e628`); VAL-01's evidence followed from that failure alone;
- the iOS sanitizer test's temporary name had lost its interpolation (`1a75da3a`, test only);
- **`verify-api` found `0207` breaking `0196`'s law V-16** (no relation references a transient file): the fingerprint's
  `artifact_id` had a foreign key to `transient_media_artifacts`.
  - The fix: the foreign key is removed (`abedd4ef`), and the 0207 verifier's census follows it (`e792f1e2`).
  - Why nothing is lost: the fingerprint stays bound to its source by its key `artifact_id` and `UNIQUE (set_id,
    part_ordinal)`, by `package_id`, `replay_version_id` and `layout_digest`, by its immutability guard, by the worker's
    insert under the part's own job lease, and by the completion check, which refuses a `REPLAY_EXPORT` completion
    without a fingerprint.
  - Its life is its own deadlines (≤ 6 h); the account's deletion cascades (`user_fk`).
  - So the fingerprint depends on no transient file, and the transient file's erasure does not depend on it.

*The PO's correction directive (2026-11-30): no more push / CI cycles; diagnosis before any rerun.*
- **Candidate head `e792f1e2`, GitHub runs.**
  - **Green:**
    - Fast mobile contract gate;
    - Android API 36 boot and Release APK;
    - iOS Release simulator app and the iPhone 17 boot;
    - Kotlin JUnit (export, S8B-06);
    - the export's swift tests on the macOS host;
    - the S8B-06 engine and adapters (xcodebuild);
    - the Targeted gate (live call);
    - `verify-api` `46365344165` (the full API and database verification, 0196's V-16 included);
    - VAL-01.
  - **iOS export rules + writer (xcodebuild, simulator), run `46365344243`:**
    - attempt 1 STALL at frame 5 / 62;
    - attempt 2 PASS (23 / 23; warm-up 5.4 s, the 62-frame test 21.9 s).
  - **The Replay gate, run `46365344169`:** iPhone 17 en PASS.
    - **iPhone 17 ar:** attempt 1 C-SEEK-PLAYING NOT TESTED (late touches); attempt 2 PASS, every case.
    - **iPhone SE:** attempt 1 C-SEEK-PLAYING FAIL. In attempt 2 C-SEEK-PLAYING PASSED, but J-SAVED-LINE and J-OPEN-ACTION FAILED, with J-OPENS-SAVED NOT TESTED.
  - **The World gate, run `46365344287`:** iPhone SE PASS.
    - iPhone 17 en: U-TAP and U-LAND NOT TESTED (a Maestro launch stopped at its bound, exit 124).
    - iPhone 17 ar: after five PASS, every Maestro launch stopped at its bound.
  - **Reruns:** each attempt 2 was asked for before the directive. Nothing was rerun or pushed after it.
- **The writer's STALL:**
  - **Where:** on the iOS simulator, with an audio-bearing writer. It predates CP2-B (the same failure on `4e768cba`, run `46340287684`).
  - **Mechanism:** a slot is returned only when `EncodeFrame` returns. The encoder's output callback runs the mux start and the audio passthrough synchronously, so a slow first mux start holds all three slots.
  - **Thin margin:** in the passing run, 5 frames take 17.1 s. A simulator that is slower overall in one run (3x on tests with no encoder) crosses the 10 s slot bound.
  - **Not established:** which call is slow. The PO allowed test-only probes only if the STALL repeated, and it did not. A pass on retry is not proof of a root cause; the risk remains.
- **C-SEEK-PLAYING, the app separated from the tool.** The player's position is wall-clock (`player-controller.ts:788`).
  - **The app:** the back step took effect during the touch itself (since ≈ 33.26 s, inside the touch at 33.06 – 33.40), and both steps landed where they were asked.
  - **The tool:**
    - **What held the main thread:** the simulator's own log shows the test driver's accessibility snapshot, taken right after each touch, holding the app's MAIN run loop for 1.59 s and 1.09 s. Every other snapshot took 0.01 s, and in the passing run 0.01 – 0.05 s.
    - **What followed:** the readout's 100 ms timer could not fire, giving a late landing (7.4) and a jump judged as a step (`max=12.1`).
  - **Verdict:** not a Replay Player defect, and nothing changed. Why the post-touch snapshot was slow in that run is not established.
- **The journey on the iPhone SE (attempt 2):**
  - **The facts:** both touches were delivered as commands, yet the selection held message 4 alone ("1 message"). By the toggle rule, the touch on message 1 had no effect.
  - **The save:** the proof world answers only the captured request (messages 1 – 4), so the save of one message was refused (RS-04), a consequence of the selection.
  - **Not established:** whether the first touch was not delivered or not applied. The step-level logs are not kept for the journey.
  - **Elsewhere:** the same journey passed on that phone in attempt 1 and on every other run.
- **The World gate:**
  - **The pattern:** only Maestro launch timeouts, and no FAIL row. Main's merge head `06c6398b` (run `46343660090`, without CP2-B) failed the same way.
  - **The app was not stuck:** on iPhone 17 ar, the native XCUITest suite on the same simulator and build ran 12 / 12 after the stalled launches, the Shared cases included.
  - **The diff:** CP2-B changes no World, Public, COSMOS or Maestro file.
- **Not changed, by the directive:** the closed video engine, the Replay Player, the gate tools, any timeout, assertion, quality setting or AAC priming.

### 23.11 Evidence on a real HONOR export file (host-side, from CP2-A.2's evidence)

No HONOR was attached during CP2-B. The file below was produced on HONOR ALI-NX1 by CP2-A.2 CP-β. Its encoder path is
unchanged in CP2-B, which adds the sanitization after it. Every step below ran on this PC, not on the phone.

- **The file:** `g2-cutsound.mp4`, 8 355 303 bytes, two parts with a cut through sound. Its sanitized copy is
  `g2-sanitized.mp4`.
- **Its metadata, as ffprobe reads it:**
  - before: `creation_time`, the language `eng`, the handler names `VideoHandle` / `SoundHandle`, and
    `com.android.version=15`;
  - after the reference rewrite: only `language=und`, with no time, no handler name and no version.
- **`mdat` and the decode:**
  - `mdat` is unchanged;
  - ffmpeg 9.0.2's `framemd5` of the full decode is identical before and after: 5 872 lines, 2 328 video frames and
    3 544 audio units, with the same pts and dts.
- **The SEI scan:** `trace_headers` counts, the same before and after:
  - 2 320 non-IDR slices and 8 IDR slices;
  - 1 SPS and 1 PPS;
  - **no SEI**.
- **The publish check:**
  - **Fingerprints:** computed from the file's two parts (1 782 + 1 762 kept units, part 1 with one priming unit).
  - **Acceptance:** the server's check accepts the sanitized file, with P = 0, in every chunking (7 B, 4 KiB, 64 KiB,
    1 MiB).
  - **Refusal:** it refuses the unsanitized original with `PUBLISH_SANITIZATION`.
  - **Timing:** the reference rewrite takes 0.40 ms; it reads and writes `moov` only.

The local evidence is kept outside the repository, in `QANDEEL_REPORTS/S8B-07/CP2-B/evidence/sanitization/`:
`g2-reference-probe.txt`, `orig.md5` / `san.md5` and `sei-and-tags.txt`.

**What this is not:**
- not the on-phone Kotlin sanitizer, which is byte-identical to the reference by the shared parity fixture but did not
  run on HONOR;
- not a Gallery copy;
- not H-1 – H-12.

### 23.12 Open, and for the Product Owner

- **NOT TESTED:**
  - the HONOR session H-1 – H-12, the iOS simulator's Photos / share / publish flow, and physical iPhone;
  - VIS-02 V-b and V-c;
  - the SEI scan of VideoToolbox's output;
  - on-phone sanitization time and memory.
- **For review:**
  - the Copy Gate (AC-23);
  - `avc1/chrm` at 10 bytes;
  - V-a's reuse;
  - the form of the product entry that opens the sheet.
- **Kept:**
  - `QAN-BL-PRIV-06`, `QAN-BL-INTEL-07`, `QAN-BL-VOICE-10` and `QAN-BL-MOB-06`;
  - `INTEL-SEMANTIC-REVIEW-01`, the mandatory release blocker and the next review;
  - CP3 (Shared Voice Notes), S8B-07's and not started.
- **Kept apart:**
  - closing the current Replay scope (CP2-A, CP2-B) is not closing S8B-07;
  - CP2-B is not closed;
  - merge only on «ادمج».
- *(Later the same day, §23.13: the Copy Gate and the entry's form are decided; `avc1/chrm` is now content-checked (D1);
  V-a's reuse stands for the PO's confirmation.)*

### 23.13 The Product Owner's R2 decisions and G-1, the creator's own path (2026-11-30, the same Draft PR; NOT MERGED)

**Authority, in order:**
- the PO's R2 acceptance decisions on the review package. They are kept outside the repository, in
  `QANDEEL_REPORTS/S8B-07/CP2-B/S8B-07_CP2-B_ACCEPTANCE_DECISIONS_R2_AR.md`;
- the PO's "S8B-07 CP2-B — G-1 FINAL AUTHORIZATION";
- the PO's "RESUME FROM SAFE POINT", which ordered the button wired end to end, unpublish on G-1's own route, the four
  `0207` scenarios verified on Linux without changing their criteria, the native D1 tests completed, the local
  environment and dry run prepared, and the PO notified when the one HONOR session is ready.

None of them authorizes a merge, a deployment, hosting or a paid resource.

**Decided (R2):**
- **The Copy Gate is CLOSED (AC-23).** `copy.ts` holds 26 rows, all APPROVED in the PO's wording. «إلغاء النشر» is used,
  never «سحب», and «العالم العام» throughout.
- **The entry's form.** The button is «إنشاء فيديو» / "Create video", in the Replay Player's bar. It is hidden unless the
  server confirms, and every later step is still checked by the server.
- **D1: `avc1/chrm` is checked by content, not only by size.** The two bytes are each a chroma-location code from the
  closed set 0 – 7, and any other value is `UNKNOWN_BOX`. This holds in all three sanitizers (TS, Kotlin, Swift). The iOS
  writer test reads the bytes from AVAssetWriter's real output and asserts they are the same across two exports. The
  native Kotlin and Swift tests run in the focused native-tests workflow. §23.4 (1) stays PROPOSED until they pass.
  *(Tightened after the first native run, below: the closed set is 0 – 5.)*
- **D2 (a): the working copy's deadline is separate from the fingerprint.**
  - `voice_private.export_delivery_windows` holds one row per export set, with `deliver_until` alone: no content, erased
    with the account.
  - `destinations` and the check before every save or share read that row.
  - The fingerprint is deleted inside the publication's commit transaction.
  - Verifiers `0183`, `0185`, `0186`, `0206` and `0207` are re-anchored; there are now 17 internals.
- **D3 – D7** as the review recorded them. D5 keeps the app's API 24 floor; no video is offered below API 29.
- **The Backlog:**
  - `QAN-BL-CI-06` is admitted (owner `CI-IOS-01`, three separate cases);
  - `QAN-BL-CI-04` gains a progress note;
  - `QAN-BL-REPLAY-PUB-01` is widened into G-1 and G-2, each with its deadline.

**G-1, implemented (not merged):**
- **`0207` §10b, the S7-01 pattern.** Four public `SECURITY INVOKER` wrappers each call one `replay_private`
  `SECURITY DEFINER`, which calls the frozen I-06C / I-05A primitives unchanged:
  - `read_my_replay_video_availability_v1`;
  - `prepare_my_replay_video_package_v1`;
  - `publish_my_replay_video_v1`;
  - `withdraw_my_replay_video_publication_v1`.

  The rules:
  - the human is `auth.uid()` alone;
  - no frozen grant changes, and no service role takes part; default-deny;
  - DOWNLOAD and SHARE never publish, and their authority is not reused for PUBLISH;
  - PUBLISH needs the explicit confirmation;
  - the upload's completion and commit stay separate from the publication;
  - a retried command answers what it committed;
  - the same command id for another request is `COMMAND_CONFLICT` (23505);
  - a serialization or `PT409` race is `SOURCE_CHANGED`;
  - «إلغاء النشر» is never gated;
  - I-05A's existing audience rules apply.
- **The API.** Four routes on the user's JWT through the Data API: `GET /replay/:replayId/versions/:versionId/video`,
  `POST …/video-packages` (PUBLISH only with `confirmed: true`), and `POST /replay/video-packages/:packageId/publish` and
  `…/unpublish`. Every answer is decoded exactly. The route census grows by four.
- **The app.** `src/replay-video/`:
  - The video controller asks the hint once per finalized version shown. It offers nothing without the hint, a phone that
    can export, and the delivery module.
  - The press prepares the DOWNLOAD package alone; «إنشاء فيديو» is no consent to share or publish.
  - It then exports through CP2-A.2's engine, unchanged. A live call stops it.
  - The export's audio parts are released whatever the outcome.
  - DONE hands the one working copy to the sheet, with the preview.
  - The sheet prepares its own SHARE and PUBLISH packages on G-1's route, publishes after the commit, and withdraws on
    G-1's route. The Replay Media Service's `DELETE public-videos/:packageId` withdraws bytes only, and the product no
    longer calls it.
- **The runtime.** The runtime entry gains an optional `replayVideoFor`, null without a Replay Media origin. The
  integration owner obtains the controller per generation and disposes it on retire. It starts no export itself.

**Declared deviations and re-anchors (each also in the PR body):**
1. **CP2-A.2's "no product surface starts an export" is re-anchored to exactly one entry.** Only
   `replay-video/video-controller.ts` calls the engine. The runtime entry names the export module's types only. Every
   other shipped surface still names nothing of it (`s8b-07-cp2a2-continuous-video-contract`).
2. **The Replay Player gains one optional prop, `video`.** It adds the act to the bar beside the lifecycle's acts and the
   overlay over the stage. Without it, the player is exactly the CP2-A player, and every existing player test passes
   unchanged. The S7-04 "passage of the Personal world only" pin admits exactly this prop. No COSMOS file, no part of
   the Replay engine, the video writer or the video's quality changes.
3. **The video's scene is laid out at the export's size** (`REPLAY_EXPORT_WORLD`, 720 × 1280), from COSMOS's own exported
   functions. Lane B's attention is not drawn into the video, as in the accepted CP-β export.
4. **S7-04's frozen pins on `replay.controller.ts`, `replay.repository.ts`, `replay.service.ts` and `replay.types.ts`**
   are re-anchored. G-1 is additive there, and every existing read, decoder and route is unchanged.
5. **`0150`'s census** admits the G-1 entry points that absorb I-06C (ABSORBED, with a conditional filter).
6. **Jest:** `expo-video` has no native player under Jest, so the delivery suite's stand-in is now global.
7. **`0150`'s list shape, in S6-04 / S6-05 / S6-06 / S6-07's static contracts.** The Replay absorbers after the forward
   dispatcher may come in groups, each under its own comment (S7-01's five, then G-1's two). Still only `_my_replay_` names
   may follow it.
8. **The Public World's "no route publishes" guard** (S5-02, S5-03A, S5-03B, S8A-05 CP1 API specs) now admits exactly the
   two G-1 routes: `POST /replay/video-packages/:packageId/publish` and `…/unpublish`. No Public World route publishes.
9. **S7-01's contract.**
   - The repository calls exactly 0169's eleven wrappers and G-1's four.
   - The only publication routes are G-1's two. A third one is caught by a new planted defect.
   - `replay-video/video-api.ts` is the one more Replay client, calling exactly G-1's four routes. A fifth route is caught by
     a new planted defect.
   - 0169 still exposes exactly the eleven.
10. **S7-03's criterion 12 pins** on the same four API files are re-pinned to the same hashes as S7-04's (item 4).

**The four `0207` scenarios on Linux:** the Focused Database Verification run 46416370626 (target 7eb4202c,
`migration-0207`) passed **13 / 13**, U1, U2, P1, A1, G0 and G1 included, with their criteria unchanged. The local failures
were the host's clock skew alone.

**D1 on the native tests** (run 46416367620, 7eb4202c):
- **Kotlin:** the Replay export module's JUnit passed, the 64-pair `chrm` fixture included.
- **Swift, on the macOS host,** read AVAssetWriter's real output. Its `chrm` is (0, 0), which CoreMedia reads as Left /
  Left.
- **Setting each byte to every value 0 – 255** showed:
  - codes 0 – 5 are each a location of their own (Left, Center, TopLeft, Top, BottomLeft, Bottom: H.273's
    `chroma_sample_loc_type`);
  - any other top-field value reads as CoreMedia's fallback, Left, exactly like 0;
  - any other bottom-field value is dropped, except 255, which reads as DV 4:2:0.

  The test's derivation, "read as a named location", therefore could not tell an unknown top-field value from 0, and it
  failed.
- **The closed set is tightened from 0 – 7 to 0 – 5 in all three sanitizers.** That is stricter: 6, 7 and 255 are refused.
- **The test now checks** that:
  - each code 0 – 5 is read as its own location, with the other field unchanged;
  - no other value is read as a location other than CoreMedia's fallback, or, for the bottom field only, 255 as
    DV 4:2:0, which is refused.

  Nothing was weakened, and the sanitizer still keeps the real file byte for byte.
- **Swift on the iOS simulator** stopped earlier, at the known writer stall: a slot did not free within its bound, and
  `finish` reported "no end of stream". This is the stall the PO accepted on attempt 2 for `e792f1e2`. It is not softened.

**Verification (local; Linux CI is the verdict where stated):**
- `verify-migration-0207`: G0 and G1 pass locally.
  - U1, U2, P1 and A1 fail on this host only at their "due now" comparisons, because the database's clock runs about
    15 ms ahead of Node (+14.3 to +15.3 ms measured; evidence in `QANDEEL_REPORTS/S8B-07/CP2-B/g1/`).
  - Their criteria are not changed. They are to be run on Linux in the Focused Database Verification.
- `0150` 28 / 28; `0169` 35 / 35.
- API (`src/replay`, `src/http-security`, `src/replay-media`): 303 / 303.
- The app: the whole mobile Jest suite, 335 suites and 4 163 tests; among them `replay-video` (10) and the player (14,
  two of them new); `tsc` clean. The
  touched contract suites: 459 / 459.

**Still open, kept:**
- the one HONOR session (AC-24, H-1 – H-12, VIS-02 V-b – V-d);
- the focused iOS simulator proof;
- the native D1 tests' run;
- G-2 (`QAN-BL-REPLAY-PUB-01`);
- physical iPhone, NOT TESTED;
- every earlier exception, which is not PASS.

CP2-B is **IMPLEMENTED / READY FOR PO REVIEW — NOT MERGED — NOT CLOSED**. S8B-07 is not closed.

### 23.14 HONOR preparation: a defect in G-1's hint, a product finding, and the local stand-in for the session (2026-11-30; NOT MERGED)

**A defect found and fixed in G-1's hint (`0207` §10b).** The first local run of the HONOR environment offered
«إنشاء فيديو» on a Replay that included QANDEEL's replies, and the press was then refused with `NOT_AVAILABLE_NOW`.
- **Cause:** `read_my_replay_video_availability_v1` checked the Replay's own half (the owner, a finalized version,
  the gates) but not the source half that I-06C's preparation derives.
- **Fix:** the hint now asks the same frozen derivation, `derive_replay_distribution_required_approvers_v1` (`0105`,
  unchanged), and offers nothing when it refuses (`55000`, `P0001`, `P0002`). It does not re-implement the rule.
- **Proof:** `verify-migration-0207` gains the step "g1 QANDEEL material". The creator's Replay of a conversation with a
  QANDEEL reply is offered nothing, and its preparation answers `NOT_AVAILABLE_NOW`. The creator's other Replay, of their
  own messages, is still offered all three. It passes locally; the Linux run is due with this head.

**A product finding for the Product Owner (not decided here).** I-06C's frozen rule refuses every Replay whose
selection includes anything QANDEEL said (`personal_source_role` other than `USER`). «إنشاء فيديو» is therefore
available only for a Replay of the user's own messages, which is a narrower product than "a video of my Replay". Nothing
in CP2-B changes I-06C. The finding is recorded in `QAN-BL-REPLAY-PUB-01` (G-1); the PO decides whether QANDEEL's
material may ever be distributed and under which contract.

**The local stand-in for the HONOR session (outside the repository, `QANDEEL_REPORTS/S8B-07/CP2-B/honor/`).** This PC
has no Supabase, PostgREST or Docker. The session runs on loopback only, reached from the phone through `adb reverse`:
- **The database:** this project's own local PostgreSQL 17 (`:55490`), migrated through `0207`. The two gates and the
  two seams are opened in this database alone, and synthetic users A (creator) and B (viewer) are seeded.
- **A Data API stand-in** answers `/auth/v1/user` and `/rest/v1/rpc/:fn` as `authenticated` with the caller's claims,
  so `auth.uid()` is the only identity, as in production. It maps SQLSTATEs to HTTP like PostgREST.
  *Declared deviation:* it is not PostgREST.
- **The API** runs `ReplayModule` alone with the production HTTP security. *Declared deviation:* not the whole app.
- **The Replay Media Service** is its own bootstrap step for step, bound to `127.0.0.1` instead of `0.0.0.0`
  (*declared deviation*), with the real media worker, ffmpeg, and `rclone serve s3` as the object store.
- **The media role** logs in with a fresh password for the session and is set back to `NOLOGIN` when it stops.

Nothing is hosted or deployed, and no paid resource is used.

**The PC-side dry run** over the phone's own HTTP routes passed **15 / 15** (synthetic data):
- the hint offers all three to the creator;
- «إنشاء فيديو» prepares the DOWNLOAD package alone; SHARE prepares its own;
- PUBLISH without the confirmation is refused, and with it is prepared;
- the export's audio is READY in about 2 s, as one AAC part of 42.5 s. All fifteen synthetic beeps are found on the
  presentation clock at their laid-out places, each with the detector's constant +6.54 ms;
- B, the viewer, is offered nothing, cannot prepare A's package and cannot ask A's export audio (404);
- after the parts are released, D2 (a) opens the working copy's window: DOWNLOAD and SHARE are allowed, for 60 minutes.

The publication's upload is not part of the PC run: a file not made by the phone's writer is refused by the fingerprint,
as intended. It is proven on the phone in the session.

**Still open:** the device proof root and its dry run, then the one HONOR session (AC-24, H-1 – H-12, VIS-02 V-b – V-d),
the focused iOS simulator proof, G-2, and physical iPhone (NOT TESTED). CP2-B stays **NOT MERGED — NOT CLOSED**.

### 23.15 UI fixes from the HONOR video proof (Product Owner, "CP2-B — UI FIXES FROM HONOR VIDEO PROOF", 2026-11-30; NOT MERGED)

The PO reviewed a screenshot of the proof build's Replay screen on HONOR and asked for three small fixes, with no wider
redesign and no change to the player's behavior.

**1. The empty space under the player.** The screenshot showed a Replay of the user's own voice message (Replay R).
- **Cause:** the reading under the timeline keeps a FIXED room (CP2-A.1 correction round, F-4), sized for a message card
  of three body lines: 124 pt at text size 1. An original-audio moment has no text (0183 R-1, CP1-B F-1), so only the
  speaker's card (42 pt) was drawn and about 82 pt stayed empty under it.
- **Fix (`ReplayMomentComposite.tsx`):** when EVERY moment of the version is read by its own sound — no text, nothing
  left out before it, and the version viewable — the fixed room is one speaker's card plus one pause frame (CP1-B's
  RA-04 / RA-05 frame: two rules, 12 pt of padding, one supporting line). That is 88 pt at text size 1.
  - The room is decided once per version, so it is still ONE height for all of the version's moments. F-4 holds.
  - A Replay with any text moment keeps the three-line room, so the CP2-A.1 layout is unchanged there.
  - Anything longer still scrolls inside the room, as before; nothing is removed or clipped away.
  - The world's frame gains the difference (36 pt at text size 1).
- **Tests:** `replay-player-layout.test.tsx`, text × 1 and × 2. An all-audio V2 version holds `readingRoom(scale, true)`
  for every moment. The same version with one text moment holds `readingRoom(scale)` for every moment.

**2. The debug line `v=OFFERED - n=-- d=--`.** It was never Product code: the HONOR proof root (outside the repository)
drew it into the player's status line. It is removed from the screen.
- The state now goes only to the evidence server, as phases and words (never a path, a token or any content).
- The device dry run reads the state from that evidence file, not from the screen.
- The R-H10 proof scene keeps its one proof-only control (+61 min), on that proof scene only.

**3. "Private copy saved" in the bar (`ReplayPlayer.tsx`).**
- **Before:** the lifecycle sentence came before the acts. With «تعديل إعادة العرض» and «إنشاء فيديو» both shown, the
  row wrapped and the sentence sat ABOVE the acts, against the system status bar.
- **Now:** the sentence follows the acts. When the row wraps, it settles UNDER them at the far side, aligned to that
  edge. The way back is aligned with the top of the acts' row while the bar carries acts or a sentence; the title-only
  bar is unchanged.
- **Test:** `replay-player.test.tsx`, Arabic and English. It checks the order (acts, then sentence), the far-side
  alignment, and the row's alignment.
- *Declared:* a screen reader now reaches the acts before the sentence. The sentence keeps its polite live region.
- *Declared:* where the sentence fits beside the acts (one act, a short sentence), it now stands after them at the far
  side instead of before them. Nothing is removed and every act keeps its 44 pt target.

**Proven fail-without-fix:** the room and bar assertions were checked by reverting each fix in place. The four new tests
fail without them and pass with them.

**Verification (local):**
- `tsc` clean and `eslint` clean on the changed files.
- `jest` over `replay-player`, `replay-composite`, `integration`, `original-audio`, `replay-video`, `replay-cosmos` and
  `replay-distribution`: 81 / 81 suites, 847 / 847 tests.
- Static contracts: `s7-03` 62 / 62, `s7-04` 66 / 66, `cp2a1` 8 / 8, `cp2a2` 15 / 15 and `cp1b-mobile-playback` 11 / 11.
  Neither changed file is sha-pinned.

The updated HONOR screenshot is for the PO's review. The video UI is not accepted until the PO reviews it.

### 23.16 «إنشاء فيديو» before the first Play (Product Owner, "HONOR REVIEW & REMAINING FIXES", option (a), 2026-11-30; NOT MERGED)

**The defect, as found on HONOR.** Pressed before any Play, «إنشاء فيديو» answered "unavailable":
- the package was prepared, but the video's build read the stage clock's `plan`;
- `plan` is the played set's map, which the clock holds only after the first Play;
- the device's own evidence showed: composite READY, stage clock present, `plan` absent, nothing built.

Pressed after Play, the same build gave a 40 s scene. The encoder (`c2.qti.avc.encoder`) reported capable, and the video
was READY in about 23 s.

**The PO's decision: option (a).** The video uses the full timing map that is available before Play. It must match the
plan used after Play. It must start no sound and move no place.

**What changed (CP2-B's own module only; the audio engine, the clock and RB-2's source are unchanged):**
- **`videoPlan`** (`ReplayVideo.tsx`): the played set's map once held; before it, the version's map read alone.
  - That map is the clock's `timelinePlan`, already drawn by the timeline since CP2-A.1 R-3.
  - The server answers both from the same plan rows and the same `buildPresentationMap`. The played set only adds file
    ids, which the phone drops before planning (`transient-playback.service.ts`).
- **Availability before Play.** The stage binds RB-2 / S4's historical availability to the played set's map only, so
  before Play it is PENDING. Laid out from it, the video would have placed the analysis by source order: not the video
  made after Play.
  - Before Play, the video path now reads the same GET once and binds it with the SAME source
    (`createReplayAvailabilitySource`) to the map it is laid out on (`historicalFor`).
  - The port is `ReplayVideoPorts.historical`, wired by the runtime from the Replay Media transports on the same seam.
  - A bare clock (no availability) stays without one, as before.
- **The build may wait.** The controller awaits the build (`create(build)` accepts a promise) and drops the scene if it
  was disposed meanwhile.

**Proof (`replay-video-before-play.test.ts`, the real clock and owner over the fake media server, 5 tests):**
- before Play, the version's map gives the SAME presentation as the played set's map after Play: its data, its place
  and time read every 50 ms across the whole length, its run starts, and its map digest;
- played from the middle (a step to the last moment first), the played set's map is still the WHOLE Replay: the same
  presentation, starting at 0;
- the video's availability read binds exactly the answer the stage binds once played. It asks no set, plays nothing,
  and leaves the moment, the phase and the place as they were;
- with no read, or an answer for another map, the video is neutral, as the stage would be;
- `videoPlan` takes the version's map before Play and the played set's after it. Proven fail-without-fix: reverted in
  place, the test fails.

**Verification (local):** `tsc` and `eslint` clean. `jest` over the Replay suites: 86 / 86 suites, 881 / 881 tests.
Static contracts: `s7-01` 32 / 32, `s7-04` 66 / 66, `cp2a1` 8 / 8, `cp2a2` 15 / 15, `cp1b-mobile-playback` 11 / 11 and
`historical-projection` 9 / 9.

**The video's length (the PO's §3).** The ready sheet showed 00:42 for a Replay whose timeline reads 0:40. CP2-A.2's
approved closing scene of 2 s would account for exactly that difference. It is checked on the saved file in the HONOR
dry run (D-4), with the beeps' sync. Nothing about the closing scene is changed.

### 23.17 HONOR dry run on 32e04fa9, the iOS writer diagnosis and the CI ledger (2026-11-30; NOT MERGED, NOT PUSHED)

**HONOR device dry run** (proof APK `2ec0117e…` built from 32e04fa9; proof package only; every tap guarded; Do Not Disturb
on). All PASS:
- D-2: the Replay with QANDEEL's reply offers no «إنشاء فيديو».
- D-3: offered, pressed BEFORE any Play, READY in 27 s. The build event: `played` false, no played plan, phase IDLE
  and place unchanged across the create.
- D-4: a new Gallery file with an opaque name; a clean container (no metadata box, times zero, faststart, one video and
  one audio track); 15 / 15 beeps within ±1 ms of one offset (6.54 ms, spread 0.02 ms).
- D-5: published, read by viewer B (200 whole, 206 range), withdrawn, then the next range and HEAD answer 404.
- D-6: after a seek to the middle (the screen shows 0:20 / 0:40), with no Play: the SAME presentation and timeline
  prints and the same 40 000 ms as D-3. The clock's `place()` reads null before the first Play, so the seek is evidenced
  by the screen, not by the clock.
- D-7: after a seek to the middle and a Play to the end: `played` true, availability BOUND, and again the SAME prints
  and length as D-3; the place (DONE at 40 000 ms) unchanged across the create. The first attempt paused during play;
  the pause did not take, the UI dumps failed while playing, and the guard refused the create tap. The re-run plays to
  the end instead of pausing.
- H-12 pre-check: the proof app's log names no path, bearer or content.

**The video's length (the PO's §3), on the saved file.** The video track is 42.000 s, 1 260 frames at 30 fps. The audio
track is 40.000 s. 40 000 ms × 30 fps = 1 200 frames, plus `CLOSING_HOLD_MS` = 2 000 ms (`replay-cosmos/export-schedule.ts`,
the PO's closing decision) = 60 frames. The 2 s is the approved closing scene, after the audio ends. Unchanged.

**iOS writer diagnosis (PO-approved, separate branch `diag/s8b-07-cp2b-writer-probe`, run 46442875848; the focused
workflow only, the Kotlin job off; never PR #420; no engine, timeout or quality change).** Test-only probes, asserting no
speed:

| | iOS simulator | macOS host |
|---|---|---|
| A, `audio.platformFormat` | 5 239.9 ms | 35.2 ms |
| A, the next longest steps | `mux.finishWriting` 1 319.1 ms, `mux.writer` 595.6 ms, `mux.startWriting` 542.5 ms, one `EncodeFrame` 282.4 ms | one `EncodeFrame` 286.9 ms, `vt.makeSession` 220.8 ms; each append ≤ 0.1 ms |
| B, the engine with two audio parts | STALL at frame 7: one slot wait of 15 388.5 ms; framesIn 4, framesOut 0, audioUnits 0 | 62 / 62 out, 96 audio units, max slot wait 0.0 ms |
| C, the engine without audio | 62 / 62 out; one slot wait of 7 060.3 ms (frame 5), all others ≤ 621.6 ms | 62 / 62 out, max slot wait 0.0 ms |
| D, avc1 child boxes the writer writes | `avcC` `pasp` (no `chrm`); VideoToolbox's format carries no chroma location | `avcC` `fiel` `chrm(0,0)`; chroma Left / Left |

No cause is asserted. The facts: on the simulator a single slot wait can exceed the engine's 10 s bound (15.4 s with
audio), and the same slot wait without audio was 7.1 s; the macOS host never waits.

**The chrm failures (8fd20dfd).**
- macOS host: `chrm byte 0 = 255 is read as DV 4:2:0, a location the sanitizer refuses`. CoreMedia reads the value 255
  as `kCMFormatDescriptionChromaLocation_DV420` in EITHER byte: top `255=DV 4:2:0/Left`, bottom `255=Left/DV 4:2:0`.
  Values 6–254 read as Left in the top byte and as nothing in the bottom byte. The test's comment (8fd20dfd) exempted
  255 for byte 1 only: the TEST is wrong, not the sanitizer. The allow-list (0–5) is unchanged: the writer writes (0,0)
  and never 255, so 255 only comes from foreign input and is refused, fail-closed. The proposed correction (the test's
  exemption covers both bytes) awaits the PO's approval of a push.
- iOS simulator: `XCTUnwrap failed … AVAssetWriter wrote chrm`. Probe D shows the simulator's writer writes no `chrm`
  box at all. Not corrected; for the PO.

**CI ledger, PR #420 (every run, as GitHub reports it; no cause assumed).**
- 8fd20dfd (pushed head):
  - API CI 46421953274 FAILURE: `verify-migration-0175` condition 9 (an unclassified function that can reach a Shared
    text body). Fixed locally in ae64c575 (G-1's three DEFINERs classified); the local replica runs it PASS.
  - Native 46421953593 FAILURE: Kotlin PASS; macOS host chrm (above); simulator chrm (above) and
    `a slot frees within the bound frame 15 of 62, 9.4 s in` → `Refused(reason: "no free slot (await ready)")`.
  - iOS Replay gate 46421953218 FAILURE: `iPhone 17 en` failed with 7 PASS and 2 NOT TESTED (C-SEEK-PLAYING:
    precondition, "Maestro delivered the touches too late…"; IOS-NATIVE-AUDIO: by construction). `ar` and SE / 16e en
    SUCCESS.
  - S8B-06 native call tests 46421953212 and iOS Targeted Gate 46421953204: the iOS jobs CANCELLED, annotated by GitHub
    "The job was not acquired by Runner of type hosted even after multiple attempts".
  - Mobile CI 46421953342 and iOS World gate 46421953229: SUCCESS.
- 7eb4202c: API CI and Native FAILURE; the other five CANCELLED when 8fd20dfd superseded them; one dispatched Native run
  CANCELLED likewise.
- Earlier heads (3c37e628, 1a75da3a, abedd4ef, e792f1e2) are recorded as GitHub lists them; no rerun was made.

**Local CI replica (PG17 :55491, isolated):** 183 PASS, 5 FAIL, 4 TIMEOUT, 15 NOT RUN LOCALLY. FAIL: Runtime Event
Publisher startup recovery (no Redis here), W3-MEGA-S export and account deletion (the 7-day grace assertion,
unexplained, outside this diff), PROD-SEC-01 (`psql` not on PATH), the two CP1-B media proofs (`FFMPEG_BIN` not set).
TIMEOUT (900 s each): Redis Streams dispatch, A2 smoke, Full Intelligence smoke, Integrated Brain v2. 0175 PASS.

### 23.18 The Product Owner's consolidated decisions, and the chrm test correction (2026-11-30; NOT MERGED)

**Decisions ("CP2-B — CONSOLIDATED PO DECISIONS"):**
- HONOR: the dry run is accepted, with D-6's and D-7's reservations kept. The unified session is approved.
- chrm: the test's exemption of 255 is corrected for both bytes; the allow-list 0–5 is unchanged; the simulator's
  missing `chrm` is to be checked against the contract, keeping the presence, content and refusal tests.
- iOS STALL: the diagnosis is accepted. No engine, timeout or quality change, and no more probes. A limited exception for
  the simulator's STALL is approved in principle at the final merge review, provided the other required evidence passes.
  The difference between the simulator and the macOS host is recorded as measured. Neither a root cause nor an iPhone's
  performance is claimed. **Exporting a video with audio on a physical iPhone stays a mandatory condition before
  production.**
- GitHub: one push to PR #420 (3edcc74a, ae64c575, 32e04fa9, 12f44f23 and this correction), then every run is left to
  finish.
- CP2-B is not closed before the acceptance evidence, VIS-02 and the user's real path are proven.

**The chrm test correction (`ReplayVideoWriterTests.testChrmHoldsOnlyAChromaLocationAsCoreMediaReadsIt`):**
- 255 reads as DV 4:2:0 in either byte (§23.17), so the exemption covers both bytes. `ExportSanitizer.chrmCodes` stays
  0…5 in all three sanitizers. 255 is still refused in both bytes by the same test's refusal loop.
- **The missing `chrm` on the simulator, against the contract.** The sanitizers' allow-list permits `chrm` in `avc1`
  and constrains it only when present (exactly 10 bytes, both bytes in 0…5). Nothing requires it. So on the simulator
  alone, a writer output without `chrm` is accepted only after proving the sanitizer keeps that file byte for byte.
  Everywhere else (the macOS host, a device) the test still requires the real `chrm` and reads its content through
  CoreMedia. The fixture tests in `ExportSanitizerTests` (the 36 kept pairs and the refusals) run unchanged on both
  host and simulator. No privacy check is relaxed.

**The local 0130 failure, compared with the previous head (the PO's limited comparison; Account Deletion's code not
touched, no task opened).** `verify-migration-0130.mjs` and migration 0130 are byte-identical on `main`, 8fd20dfd and
this head. CP2-B only adds 0206 and 0207, and neither names account deletion. The SAME verifier was run on the isolated
cluster (:55491), each time on a freshly built database:
- with main's migrations (205, without 0206 / 0207): 2 of 8 runs failed;
- with this head's (207): 3 of 8 runs failed.
Every failure is the same assertion: `a short grace period (7 days) before the final deletion` (`grace > 6.9 && grace <= 7`,
from the database's `final_at` against the test process's `Date.now()`). It is intermittent and reproduces without
CP2-B's migrations. No cause is asserted; on GitHub, API CI's own run of it is the reference. The evidence is kept
outside the repository (`evidence/ci-consolidated/0130-compare/`).

### 23.19 The HONOR session and the affected-cases pass (2026-11-30; NOT MERGED, NOT PUSHED)

**Run.** The unified HONOR session ran on the local stand-in (PG17 :55490 `cp2b_honor`, the local Replay Media Service,
the throttle relay), with every tap guarded, on the device's own app only. After the PO's "CP2-B — HONOR FINAL ACCEPTANCE
REVIEW", only the affected cases were redone. Evidence is kept outside the repository
(`E:\QANDEEL_REPORTS\S8B-07\CP2-B\honor\out\` and `evidence\`).

**Two product fixes, local commits, not pushed:**
- `2717d78a` (H-7): a client that cancels a public upload after the store stopped reading crashed the Replay Media
  Service with an unhandled stream `'error'`. The tee now absorbs it and the abort listener is removed. A new test proves
  the cancelled upload is INTERRUPTED and the process survives; it failed without the fix. The PO approved the direction.
- `be74f66c` (H-3): the shared video's file name was `video-<package id>`. It is now an opaque `QANDEEL-<8 hex>`, minted
  per export from the platform's random source. It names no package, Replay or internal id. A new test asserts the shape,
  the absence of any id, and that two mints differ; it failed without the fix.

**Results:**
- H-1 … H-12 pass. H-8 is a call **stand-in** only: the real call is NOT TESTED.
- The final affected-cases pass (`out/final/20261130-183719`): 7 PASS.
- VIS-02:
  - V-a by diff;
  - V-b: 7 / 7 **distinct** frames (36, 204, 396, 600, 804, 1020, 1224), minimum similarity 0.99089. A first V-b run
    counted one frame several times; it is invalid and is not counted. The picker now takes the last drawn frame at or
    before each instant, and the comparison requires 7 distinct frame indices;
  - V-c: 15 / 15 within ±1 ms;
  - V-d on the phone: NOT TESTED; indirect evidence only.
- The share chooser shows the opaque name only.
- Cleanup of the stopped H-8 / H-9 uploads: EXPIRED within 7 s; 8 ledger keys, 0 unerased; 3 objects WITHDRAWN; the store
  is empty; no live upload.

**Findings, not fixed:**
- A late-erasure stamp can be written although the erasure was on time: the sweep runs before the claim, and erasure
  happens ≤ 9 s after a key becomes claimable.
- The export module sweeps its folder at app launch, as well as at export start.

**The acceptance failure raised by the PO.** The whole-call Replay video had no topic names. Exporting a Replay that
includes QANDEEL's replies was refused. Diagnosis:
- A: the I-06C source half refuses every non-USER unit (`0105:580-590`).
- A2: both I-06C seams always refuse in production. HONOR replaced them in its own local database only, which proves
  nothing about production.
- B (N-1): names are removed in three layers: SQL V1 projection, API, mobile decoder.
The diagnosis was sent to the PO outside the repository (`S8B-07_CP2-B_REPLAY_ACCEPTANCE_DIAGNOSIS_AR.md`).

### 23.20 The Product Owner's final product decisions, and `REPLAY-DIST-01` for review (2026-11-30; CONTRACT AND PLAN ONLY)

**Decisions ("S8B-07 CP2-B — FINAL PO PRODUCT DECISIONS", all explicit):**
- **D-1:** In their own Personal conversation, the user alone approves their own words and QANDEEL's. They may make a
  Replay of the whole call or of selected parts, and export it with both original voices. QANDEEL gives no independent
  approval, and no disclosure acknowledgement is added: performing save, share or publish is the consent.
- **D-1b:** All three destinations (DOWNLOAD, SHARE_EXTERNALLY, PUBLISH), with identical admissible content.
- **D-2:** The visual analysis is essential and may be exported, saved, shared and published, even with personal
  information or project names. This is an explicit A-3 exception for Replay videos, with no further approval.
- **D-3 (CW2-08):** An eligible Replay user can create, save and share externally. PUBLISH follows the usual Public
  rules. There is no extra Replay moderation and no new commercial condition or usage limit. Verification binds to the
  real permission, entitlement and availability gates; no fake approval and no test-environment bypass proves production
  readiness. An unimplemented condition goes to the PO, with its impact and options, before any decision.
- **D-4:** Replay shows each topic's historical name, from the moment it was known, never projected backward, in the
  player and the video. Prove that the stored grounding wording works as that name; if it does not, present the problem
  and the options without choosing.
- **D-5:** One identical video for all three destinations, with every historical name and the visual analysis.
- **D-6:** A topic is unnamed until its name is actually determined. No guessed or temporary label.
- **Acceptance:** the original audio with both voices; a picture showing the analysis, topics, relations and names
  evolving over time; a synchronized high-quality video that can be saved, shared and published. **CP2-B is not complete
  until this works.** The PO will make a free real call and its Replay and video after Replay is complete. That does not
  replace engineering tests.
- **Governance:** any change to product behavior, permissions, scope or acceptance goes to the PO first, with options.
  Required functions are not deferred or hidden.
- **Authorization:** contract and plan only. No implementation, push, rerun, merge, deployment, hosting or paid
  resources.

**Delivered for review (outside the repository).** One integrated contract and a limited plan:
`E:\QANDEEL_REPORTS\S8B-07\CP2-B\REPLAY-DIST-01\S8B-07_CP2-B_REPLAY-DIST-01_CONTRACT_AND_PLAN_AR.md`.

The contract text (its §2) binds nothing until the PO approves it and the change that carries it merges. It defines
`REPLAY-DIST-01`, which `CA-S8A05-A3` §1 names but no document defined:
- the scope is the creator's own `MY_WORLD` Replay;
- every selected unit is admissible, the user's and QANDEEL's;
- the approver set is the creator alone, by CW2-02 §26 / CW2-05 §23 and A-3 §4;
- performing the action is the consent, with no acknowledgement;
- the A-3 §3 exception covers Replay videos only;
- one identical file goes to all three destinations;
- names are historical only and absent until known;
- distribution is gated by the real operator gates `PERSONAL_REPLAY` and `REPLAY_AUDIO_DISTRIBUTION`, which no migration
  opens.

**The D-4 proof did not hold.** The grounding wording is temporally exact: it is bounded by the Thread's establishing
Session Position, over immutable resolutions. It is not shown to be a topic name. In INTEL-LIVE-01's real-model h3
runs, a scripted Arabic scenario, 3 of 15 valid new-focus grounding anchors read as topic names. The others were generic
words, a bare verb, or QANDEEL's own name as heard by ASR. In HONOR, both names are mentions of people. Aliases carry no
Session Position, so no alias can be proven current at a past moment. Options N-A … N-D are put to the PO, with no
choice made.

**Unimplemented conditions put to the PO (no default implemented):**
- Q-1 the name source (D-4).
- Q-2 Safety: CW2-08 §19 requires "Safety allow", and no Safety runtime exists.
- Q-3 PUBLISH: the usual Public rule today is that no Public publication is possible in production. The Public CW2-08
  seam `resolve_public_publication_prerequisites_v1` answers `NOT_EVALUATED`, there is no Public publish operator gate,
  and there is no moderation runtime.
- Q-4 account erasure: once save or share opens, I-06C authorization and approver rows put the creator in the uncovered
  `REPLAY_OUTSIDE_PERSONAL` class (`0169:1318-1319`), so their account erasure is `BLOCKED` (`QAN-BL-ACCT-03`).
- Q-5 "selected parts": a Replay covers the whole call or one contiguous part (`resolve_personal_range_v1`). Several
  disjoint parts are not supported.

**Plan, subject to the answers:**
- one forward migration `0208`:
  - M-1, the source half;
  - M-2a / M-2b, both seams replaced forward and bound to the real gates;
  - M-2c, only for a Public choice that needs it;
  - M-3, `read_my_replay_moment_analysis_v2`, with V1's analysis byte-identical and no `origin`;
  - M-4, only for erasure option E-1;
- the API and mobile name path;
- tests with no seam replaced in the proof;
- the HONOR affected cases only, with the gates opened by the operator functions alone.

Engines, COSMOS, the Video Writer, the sanitizer and the CP2-B delivery path are unchanged. Nothing is implemented.

### 23.21 Q-1 … Q-5, the Stage 9 continuity addendum, and the final `REPLAY-DIST-01` candidate (2026-11-30; CONTRACT AND PLAN ONLY)

**The Product Owner's resolutions ("FINAL PO RESOLUTIONS Q-1 THROUGH Q-5", all explicit, added to D-1 … D-6 and D-1b):**
- **Q-1, historical topic names.** Replay's responsibility is separated from QANDEEL's intelligence.
  - Renaming (`0198`) is kept and not rebuilt.
  - Replay shows the name actually known and shown at the historical moment: the user's alias or the grounding wording.
  - No current name is projected backwards, and no alias is shown before it was known. A topic with no known name is
    unnamed.
  - The player and the video match, and nothing is invented or improved after the fact.
  - The timing is bound by the smallest engineering change, and old data without temporal evidence is explained.
  - Smart, meaningful naming is added explicitly to `INTEL-SEMANTIC-REVIEW-01` (CRITICAL, a mandatory production
    release blocker), and the name mechanism must accept it without a Replay rebuild. No N4 in CP2-B.
- **Q-2, S-1 modified.** Save and share of one's own Personal conversation need no further content-safety evaluation:
  - no new runtime, model cost, acknowledgement or human approval;
  - a policy decision, recorded in the contract and in `clearance_basis` with its correct meaning;
  - no claim of a prior Safety evaluation unless it is proven to exist.
  
  Publishing follows the shared Public rules. Ownership, isolation, authorization, privacy and file security are kept.
- **Q-3, complete Replay-side readiness now; production integration in Stage 9.**
  - Ready now: upload, publish and the Public link; access and viewing rights; withdrawal and cleanup; one file for every
    destination.
  - Constraints: the shared Public path only, with no separate Replay publishing system and no uncontrolled exception;
    production publishing is not opened.
  - A design for proving the integrated path locally, with real authorization and no function-body replacement, no
    fabricated approvals and no gate bypass. If a part of the Public system is needed for that proof, it is to be named
    precisely, sized, and put up for review first.
  - Stage 9 is committed explicitly to include Replay.
  - Local acceptance is not release, and an unproven publishing function is never PASS. G-2 and
    `QAN-BL-REPLAY-PUB-01` are kept.
- **Q-4, E-1, Replay-scoped.** Covered:
  - personal distribution packages, approvers, authorizations and delivery records;
  - working copies;
  - uploads in progress or stopped;
  - published videos, keys and rights.
  
  No orphan may remain, and no other user may be affected. Videos already saved on the phone or shared outside the app
  are not touched. Project-wide erasure stays in Stage 9.
- **Q-5, R-1.** A Replay covers the whole call or one contiguous part; several independent Replays are allowed, and there
  is no joining of disjoint parts. No change to the audio engine, the player, the Timeline or the video engine. Both
  voices are tested in the whole call and in a part.
- **Required corrections and evidence:**
  - service availability vs individual entitlement, with no new commercial entitlement system;
  - names proven, with their source, and unchanged between preview and export;
  - V-b with real topic names;
  - V-c on the USER and QANDEEL tracks;
  - V-d kept truthful, with a plan to close it or an explicit decision;
  - one delivered file, with no claim over external re-encoding;
  - erasure tested in the save, share, publish and in-flight-upload cases;
  - G-2 per its approved scope;
  - live-call priority;
  - H-8 not a real call;
  - the physical iOS requirement;
  - no earlier gate-bypassing proof counted as production authorization.
- **Boundaries:** inside S8B-07 CP2-B. No rebuild of COSMOS, the audio engine, the Video Writer, the MP4 sanitizer, the
  Replay Player or the proven distribution services. `2717d78a`, `be74f66c` and `2865991d` are kept. `0208` stays a
  proposal, forward-only.
- **Authorization:** contract and plan update only. No implementation, push, CI rerun, merge, deployment, hosting, paid
  resources, CP3, `INTEL-SEMANTIC-REVIEW-01` or Stage 9.

**"MANDATORY STAGE 9 CONTINUITY AND NON-REGRESSION ADDENDUM":**
- A-1 … A-10, the Stage 9 integration obligations.
- B, the no-regression closure gate.
- C, recording in the governing records, each obligation with its identifier, owner, scope, status, dependencies,
  acceptance criterion and blocking effect, using existing identifiers and creating no duplicate.
- D, every open release blocker kept, with no owner changed.
- E, a continuity matrix with the list of updated files.

**Recorded where:**
- `QAN-BL-REPLAY-S9-01`: new, admitted by the PO's explicit designation. It is the one place that holds A-1 … A-10, B
  and D, and it references the existing items.
- Roadmap §5.1, plus banners in the Project Map and Current State.
- `REPLAY-DIST-01` §11.
- Notes on `QAN-BL-INTEL-07` (smart naming), `QAN-BL-PRIV-06`, `QAN-BL-ACCT-03`, `QAN-BL-ACCT-01`,
  `QAN-BL-REPLAY-PUB-01` and `QAN-BL-VIS-02`, none changing a status.
- Stage 9 has no scope document of its own: it is an owner label in the backlog and the roadmap's §5 layer. The item and
  §5.1 therefore carry its scope and closure criteria.

**The final candidate:**
[`REPLAY-DIST-01`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-07_REPLAY_DIST_01_CONTROLLED_AMENDMENT_v1.0.md),
NOT EFFECTIVE. The consolidated Arabic report, with the plan, the test matrix and the continuity matrix, is
`E:\QANDEEL_REPORTS\S8B-07\CP2-B\REPLAY-DIST-01\S8B-07_CP2-B_REPLAY-DIST-01_FINAL_CANDIDATE_AND_PLAN_AR.md`.

**Design of the historical alias binding (the smallest change).** `set_conversation_thread_alias_v1` is replaced forward
with the same signature, outputs and grants.
- First, before it reads or locks anything else, it takes `FOR SHARE` on every semantic clock of the caller, in a fixed
  order.
- It then records each Session's committed position, as an append-only child row of the alias.
- In a Session with a bound, the alias is known after that position. A Session with no bound began after the alias.

The one uncovered boundary is a Session created, with its first message committed, inside the alias's own commit window.
It is declared, with the lock-order and concurrency analysis required at implementation.

Old aliases without a bound are never shown in a Replay. None is hosted, since `0197` – `0200` are not hosted. The
grounding wording needs no new evidence.

**Plan (proposed `0208`; nothing implemented):**
- M-1, the source half;
- M-2a, the analytical seam;
- M-2b, the CW2-08 Replay seam on the real gates, with the Q-2 policy basis and PUBLISH delegated to the shared Public
  seam;
- M-2c, the availability hint v2, with a truthful "Public publication not available yet" state and the button shown;
- M-3, the alias binding, `resolve_thread_name_at_v1` and `read_my_replay_moment_analysis_v2`;
- M-4, the Replay-scoped erasure.

Replacing either seam's body changes the live text that verifiers 0105 / 0107 / 0121 / 0169 / 0207, their support and
two static tests assert. Those assertions are re-anchored and declared: from the text to the behavior in the closed
state. This is not a weakening.

**New facts put to the Product Owner (none was known when the decisions were taken):**
- **N-1:** PUBLISHED cannot be reached without replacing a body, because the Public CW2-08 seam always answers
  `NOT_EVALUATED`. The exact part that would make it provable is `PUB-GATE`: a closed operator gate, and a forward
  replacement of the Public seam that applies to every Public source equally. Size: about 250 – 350 lines of SQL, a
  re-anchor of 17 Public verifiers' `captureSeam`, about 20 static tests, and a new verifier. Option (a): do it, closed,
  in CP2-B. Option (b): do not, prove up to the seam, and leave PUBLISHED and what follows NOT TESTED until Stage 9.
- **N-2:** how a second account reaches a published Replay (G-2). Option (a): a link inside the app and the publisher's
  list, with no semantic-field placement. Option (b): semantic placement, which is larger and goes to Stage 9.
- **N-3:** a PUBLISH preparation creates Public-side rows (Identity, Experience, commands) in the `PUBLIC` erasure class
  (`0169:1306-1317`, `QAN-BL-ACCT-01`), which Q-4's Replay-scoped coverage does not include.
- **N-4:** the roadmap's Stage 9 entry (5), Replay in the unified Credit balance, beside D-3 and A-7. It is kept as
  recorded and not reinterpreted.
- **N-5:** "QANDEEL REAL EXPERIENCE 01" has no identifier in the repository. None was created.

### 23.22 N-1 … N-5, the corrected names design and live-call priority (2026-11-30; FINAL CONTRACT AND PLAN CORRECTION ONLY)

**The Product Owner's resolutions ("FINAL PO RESOLUTIONS N-1 THROUGH N-5", all explicit, added to D-1 … D-6, D-1b, Q-1 …
Q-5 and the Stage 9 addendum):**
- **N-1-B. No `PUB-GATE` in CP2-B.**
  - CP2-B proves Replay's real path as far as the closed Public gate, with no gate bypass and no function body replaced.
    It proves: authorization, the package, file integrity, the upload and attachment, reaching the gate, the correct
    refusal there, and rollback and cleanup with no orphan.
  - To Stage 9: `PUB-GATE`, `PUBLISHED`, viewing from another account, withdrawal after a real publication, and the
    Safety / moderation / entitlement / launch integration. None of these is PASS before it is proven.
  - AC-R3 is split into AC-R3a (engineering acceptance now) and AC-R3b (production acceptance in Stage 9).
  - Publishing stays in the product's scope. G-2 and `QAN-BL-REPLAY-PUB-01` stay open.
- **N-2-C. A new product decision; N-2-A and N-2-B are rejected as stated.** The Public World is a world of topics, ideas
  and interests, not a social network of people.
  - The publisher chooses the idea cluster, and others discover and watch the video there.
  - Privacy rules: no public personal pages; no public list of a person's publications; no path into another person's
    Personal or Shared World; no new means of personal contact; no disclosure beyond the published material; the person
    decides the place; no automatic place is imposed.
  - It is recorded in the Public World's own contract. The mechanism is Stage 9's: no COSMOS redesign, no Replay rebuild,
    and no interim personal page.
- **N-3-B. Replay-scoped Public data erasure.**
  - Covered: the Public rows the Replay bridge itself created, including a Public Identity created by it and used by
    nothing else. The identity is analysed and never ignored.
  - Kept: independent Public data, and a shared identity.
  - There is no project-wide claim. `ACCT-01`, `ACCT-03` and `ACCT-DEL-02` keep their scope and owners.
- **N-4. The existing Stage 9 commercial decision is kept.** Replay joins the unified Credits in Stage 9.
  - Real consumption and cost stay measured.
  - D-3 does not cancel this.
  - No prices, quotas or limits without the Product Owner, and no Credits now.
- **N-5. `QANDEEL-REAL-EXPERIENCE-01`,** a mandatory product-acceptance milestone.
  - Ownership: owner the Product Owner; technical support Claude Code; review ChatGPT.
  - Timing: after Replay is complete in its approved scope, and before production launch. It is not deferred past
    Stage 9.
  - Conduct: a real, unscripted call with no intervention. Public publishing is not counted.
  - Measurements: twelve.
  - Data use: it may feed `INTEL-SEMANTIC-REVIEW-01` only with the Product Owner's consent.
  - Never PASS before it happens. Paid AI needs separate prior approval.
- **Authorization:** final contract and plan corrections, and governance documentation. Not authorized: implementation,
  push, CI rerun, merge, deployment, hosting, paid resources, Stage 9, CP3, `INTEL-SEMANTIC-REVIEW-01`.

**§6.1, the historical-name design, corrected (`REPLAY-DIST-01` §7.2 – §7.4).** §23.21's design read "no bound" as "the
alias came first" and declared one uncovered window. Both are removed.
- **Three parts:**
  - a per-person, transaction-scoped naming lock: exclusive in the alias function, shared at Session creation, and never
    taken by a semantic commit;
  - a Session baseline (`alias_high_water`), written by the forward-replaced clock-provisioning trigger (`0065`);
  - the alias bound (`known_after_sp` per Session), written under `FOR SHARE` on the person's clocks.
- **Exactly one piece of evidence per pair:** the lock orders every Session creation against every alias, so every
  (alias, Session) pair has exactly one.
- **The resolver shows an alias only on positive evidence:** a baseline high-water mark that covers it, or a bound below
  the position. A missing row is never evidence.
- **Evidence classes:** `BASELINE` / `BOUND` / `GROUNDING_RESOLUTION` / `NONE`. An old alias in an old Session is the
  explicit "no temporal evidence" class and is never shown.
- **Other properties:**
  - the API's isolation is `READ COMMITTED`, and the function refuses any other level;
  - the lock is per person, so other people are never affected;
  - lock order: naming lock, then the clocks;
  - the rename's own `lock_timeout` is below `deadlock_timeout`, so a conversation transaction is never a deadlock victim;
  - a rename after a Session ends is bound at its sealed end, so preview, player and export can never differ.
- Renaming keeps its signature, outputs, grants, ledger and refusals.

**§6.2, live-call priority (`REPLAY-DIST-01` §12):** three cases, from the existing rules:
1. Starting Replay, an export or an upload during a call: refused with `LIVE_CALL_ACTIVE`.
2. A call during production: the call cancels the export (D-5), and the intermediates are deleted.
3. A call during an upload: the upload is stopped (control D, AC-18), the attempt ends `INTERRUPTED`, the partial
   object is cleaned up, and no publish starts.

The local proofs measure each case, and the call's own latency against a baseline. They are engineering evidence only. A
simulated call is never a real call, and real concurrent-call and pool-isolation evidence stays mandatory before launch
(`QAN-BL-REPLAY-S9-01` A-8 / A-9).

**§6.3:** tests are not weakened. The re-anchors described in §23.21 add positive and negative behavioural tests and keep
every refusal with the gates closed. Because of N-1-B, no `PUB-GATE` re-anchoring is planned.

**Recorded where:**
- [`REPLAY-DIST-01`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-07_REPLAY_DIST_01_CONTROLLED_AMENDMENT_v1.0.md):
  status line, §7.2 – §7.4, §9 – §13.
- New: the Public World's own candidate amendment,
  [`PUB-SEL-01`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-07_PUBLIC_WORLD_USER_SELECTED_PUBLICATION_CONTROLLED_AMENDMENT_v1.0.md).
  The Public World Product Definition v1 is hash-pinned and stays byte-identical, as earlier Public amendments left it.
- The canonical authority index.
- The backlog: `QAN-BL-REPLAY-S9-01` A-1 / A-4 / A-5 / A-9 sharpened, A-11 / A-12 added and gate B extended; notes on
  `QAN-BL-REPLAY-PUB-01`, `QAN-BL-ACCT-03`, `QAN-BL-ACCT-01` and `QAN-BL-INTEL-07`; still 121 items.
- Roadmap banner and §5.1.
- Project Map banner, and §5's first entry `QANDEEL-REAL-EXPERIENCE-01`.
- Current State banner.
- Outside the repository: the CP2-B Execution Plan annex and the Arabic final review.

**One new conflict, proven, for the Product Owner.** The effective S8A-05 Public placement amendment says "a person never
picks a region" and "Nothing but the reviewed dominant sub-region chooses the place" (A-4(a), A-4(c)). N-2-C has the
publisher choose. `PUB-SEL-01` narrows A-4 for Replay videos only, as N-2-C directs. A-4 stays effective for directly
written topics and "Publish from QANDEEL" topics. Whether publisher-selected placement extends to them is put to the
Product Owner. It does not block CP2-B.

### 23.23 C-1, and `REPLAY-DIST-01` implemented locally (2026-11-30; LOCAL COMMITS ONLY — NOT PUSHED, NOT MERGED, NOT EFFECTIVE)

**The Product Owner's authorization ("S8B-07 CP2-B FINAL IMPLEMENTATION AUTHORIZATION — REPLAY-DIST-01", PO APPROVED;
local implementation and validation only).** Push, CI rerun, merge, deployment, hosting, paid AI or paid resources, Stage
9, `PUB-GATE`, CP3, `INTEL-SEMANTIC-REVIEW-01` and S8B-08 stay NOT AUTHORIZED. No approved product decision changes.

**C-1, a product decision (answers the conflict §23.22 put to the Product Owner).** The publisher chooses the idea
cluster for EVERY Public content type: directly written topics, "Publish from QANDEEL" topics and Replay videos.
- QANDEEL may suggest a cluster; the person decides. Nothing is placed automatically.
- The engine may organize semantically only INSIDE the chosen cluster. The visible cluster is distinct from the internal
  placement.
- The privacy rules stay mandatory for all three types.
- The mechanism is Stage 9's. No Public engine or COSMOS change now.
- Recorded in [`PUB-SEL-01`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-07_PUBLIC_WORLD_USER_SELECTED_PUBLICATION_CONTROLLED_AMENDMENT_v1.0.md)
  (rewritten for all three types: §3 – §4 bind alike, §6 narrows S8A-05 A-4(a) / A-4(c) for all three, the hash-pinned
  originals stay byte-identical, the earlier §3 vs §4/§6 conflict is removed), the `REPLAY-DIST-01` amendment (two
  edits), the canonical authority index and `QAN-BL-REPLAY-S9-01` A-11.

**What is implemented (migration `0208_s8b_07_replay_dist_01_v1.sql`, the API and the mobile app).**
- **M-1, the approvers (D-1, D-1b).** `derive_replay_distribution_required_approvers_v1` admits every SELECTED item that
  is a `MY_WORLD` Personal unit of the manifest's Session, `USER` or `ASSISTANT`, owned by the creator: the person's
  voice, QANDEEL's voice and QANDEEL's analysis. The creator is the sole approver. Another person's unit, a unit of another
  Session, an item without a unit, a role mismatch and anything outside the creator's rights keep 0105's refusal.
- **M-2a, the analytical seam (D-2).** The creator alone, for a projection wholly the creator's `MY_WORLD`; everything
  else answers 0105's `UNRESOLVED`, which fails preparation closed.
- **M-2b, the prerequisites seam.** `CLEARED` only when `PERSONAL_REPLAY` and `REPLAY_AUDIO_DISTRIBUTION` are both open
  (feature AND launch, as the operator functions set them) AND the entitlement holds (the creator's own finalized
  `MY_WORLD` Replay, its package's own destination); otherwise `REFUSED`. Service availability is kept separate from
  entitlement. The basis states the truth (Q-2): "no evaluation claimed" for save and share, "the shared Public
  publication seam" for publishing. No migration opens a gate, and no safety result is invented.
- **M-2c, the hint v2.** `read_my_replay_video_availability_v2` answers `create_available`, `share_available` and a
  `publish_state` (`AVAILABLE` / `PUBLIC_PUBLICATION_NOT_OPEN` / `NOT_AVAILABLE`) read from the shared Public seam
  itself. Reading writes nothing and creates no Public row. The API decodes it strictly; the sheet says «النشر في العالم
  العام غير مفتوح بعد.» / "Publishing in Public World is not open yet." (a PROPOSED Copy Gate row) and offers no press.
- **M-3, the historical names (§7.2 – §7.4).** The per-person naming lock, the Session baseline, the alias bound and the
  resolver `replay_private.resolve_thread_name_at_v1`, read through `read_my_replay_moment_analysis_v2` (the v1 answer
  byte for byte, plus one `{text, source}` name per analysis Thread: `USER_ALIAS` ≤ 60, `GROUNDING_WORDING` ≤ 80, or
  `NONE`). The rename keeps its signature, outputs, grants, ledger and refusals; its own `lock_timeout` (500 ms → `55P03`)
  is retried by the API at most three times. The mobile decoder carries the name to the Replay COSMOS, which already drew
  `name.text`, so the player, the preview and the video share one scene. No N4 and no smart naming.
- **M-4, Replay-scoped erasure (Q-4, N-3-B).** `account_erasure_private.erase_replay_distribution_v1` erases what the
  Replay bridge itself created, including a Public Identity used by nothing else; an identity also used independently is
  kept (`BLOCKED` for that class alone, nothing deleted); every storage key becomes due. The five distribution guards are
  narrowed in place by the same erasure prefix 0169 uses, and the census gains nine probes in place.

**Declared re-anchors (equal or stronger; none removes a refusal).**
- `verify-migration-0105`, `0107`, `0121`: each seam capture reads its production text from the one support helper
  (`productionSeam`), before and after 0208; a weakened or simulated body is still refused.
- `0150` (the one Replay deleter), `0164` A06 (the `REPLAY_OUTSIDE_PERSONAL` owner text), `0169` A02 / A03 / A07 / A09,
  `0175` (the two v2 reads classified `EXCLUDES`), `0183` A5s (the bodies 0208 recreates or narrows, pinned to 0208's
  literal text).
- `0194`, `0195`, `0196`: exactly 0208 follows 0207.
- `0207`: C1c and S1 read the production seams through one helper (before 0208 as pinned; after, 0208's rules and no
  probe); its migration order admits 0208; G1's production posture now proves that the PRODUCTION seams offer the
  creator «إنشاء فيديو» and sharing, the hint v2 says `PUBLIC_PUBLICATION_NOT_OPEN`, a stranger is offered nothing and a
  closed gate offers nothing; G1's QANDEEL step proves the derivation now resolves QANDEEL's reply to exactly the
  creator (the voiced case is verify-0208 T-DB-02a). Its "the key is due now" checks are read on the database clock (as
  its own end check already was): a Windows JavaScript clock advances in ~15.6 ms steps and failed locally.
- API `replay.spec` isolation guard: admits the v2 reads in place of v1. Mobile tests: the v2 shapes.
- No `PUB-GATE` test is touched (N-1-B).

**Further declared re-anchors (equal or stronger; validation, 2026-11-30).**
- `verify-migration-0105` X01 / X02 / X03 / X09 and `0107` g2. Before 0208 each pin is exactly the original. After 0208:
  - X02: the creator's own projection resolves to the creator, and an unknown projection is still UNRESOLVED and names
    nobody.
  - X03: an unknown package is REFUSED / NOT_ENTITLED, with the true basis.
  - X01: still refused with `REPLAY_DISTRIBUTION_ANALYTICAL_AUTHORITY_UNRESOLVED` once the Session is not the creator's.
  - X09: QANDEEL's material prepares, with the creator as the sole approver.
  - g2: the source gate is proven with a changed text, and another person's unit is refused (`AUTHORITY_UNRESOLVED`)
    even with the source gate removed.
- The S7-03 / S7-04 proof rows and wires were re-captured, exactly as their headers document, on a fresh database through
  0208 and through the real `ReplayService`. They now carry `thread_names`.
- Root contracts, on exact terms pinned by count:
  - `acct-del-01`: 0208 only READS `qandeel.account_erasure`, in its one guard read and its one check;
  - `canonical-home-placement-engine`: 0208 reads one Thread by id and owner, writes no Thread or Home and defines no
    placement. The 0208 verifier's one fixture Home carries the scheme id and engine version once each, as values;
  - `conversation-focus` typed transport: the conversation repository reads the identity once, for exactly `55P03`, with
    at most three attempts.

**Validation (local only; no push, no CI rerun).** All numbers are real runs on 2026-11-30.
- **PG17, a fresh database with every migration through 0208 (209 files).** `verify-migration-0208` passed 29/29 in three
  runs. The T-DB-09 measurements:
  - Commit latency p50 / p95 / max, in ms:

    | Run | Baseline | During renames |
    |---|---|---|
    | 1 | 3.72 / 6.05 / 6.28 | 3.66 / 7.37 / 10.38 |
    | 2 | 2.49 / 3.74 / 5.13 | 2.76 / 4.62 / 6.95 |
    | 3 | 2.92 / 3.82 / 5.00 | 2.77 / 4.55 / 5.50 |

    0 renames gave way.
  - A commit behind a rename waited 183 – 197 ms. Another person's commit took 3.6 – 7.7 ms.
  - Stress: 2537 – 4024 commits and 823 – 1324 renames in 8 s, with 0 deadlocks and 0 writer errors.
  - Rename cost at p50: 10 Sessions 2.3 – 4.7 ms; 100 Sessions 7.4 – 16.5 ms; 1000 Sessions 44 – 182 ms. Run 1 and run 3
    ran beside the mobile test suite.
- **The CI replica (`api-ci.yml`, single-line steps): 173 PASS / 20 FAIL / 14 NOT RUN LOCALLY.** 13 of the 20 FAILs were
  0208 re-anchors and pass on re-run: QAN-CW-REM-03, PROD-RETRY-01, ACCT-DEL-01, S7-01, S8A-04, S8B-02, INTEL-04, 0195,
  0196, 0207, 0208, the media worker and the media service. The 7 that remain are environmental:
  - five need Redis, which is not installed here;
  - PROD-SEC-01 needs `psql` on the PATH;
  - W3-MEGA-S (0130) compares a database `final_at` with the JavaScript clock (`grace <= 7` days). This is the same
    Windows clock class as 0207's, and 0130 is not touched.
- **The grouped CI steps: 52 / 52 PASS** (0105 and 0107 after their re-anchors).
- **API:**
  - `tsc` passes;
  - the full Jest suite: 8001 passed and 13 failed. All 13 were the S7-03 / S7-04 proof specs with the stale wires, and
    they pass 13/13 after the re-capture.
- **Mobile:**
  - `tsc` passes. Expo lint shows 0 errors (121 pre-existing warnings; the touched files are clean);
  - the full Jest suite: 4171 / 4173. The 2 failures are 5-second timeouts in `cosmos-personal-centring` under parallel
    load, and the suite passes alone, together with replay-player and replay-composite (111 / 111).
- **Root contracts:** 1926 / 1926 PASS (`node --test tests/*.test.mjs`, 780 s), after eight declared re-anchors on exact terms: `acct-del-01`, `canonical-home-placement-engine`, `conversation-focus` typed transport, `s7-01` (the two v2 wrappers in place of v1), `s7-03` / `s7-04` (the Replay API and replay-history-api hash pins, previous pins recorded; 0208 the sixth approved later Replay migration), `s8b-05` (0208 follows 0207) and `thread-establishment-evaluator` (as the engine contract). The task-closure governance contract passes 25 / 25.
- **Copy Gate:** the one new row («النشر في العالم العام غير مفتوح بعد.» / "Publishing in Public World is not open yet.")
  is PROPOSED and awaits the Product Owner.

**HONOR ALI-NX1** (a release proof APK built at `7a0fb333`; the v3 world on a fresh database; production seams only; the
gates opened only through the operator functions; Do Not Disturb on). The first attempt stopped at H-R2a: the local
stack served an `apps/api/dist` built before 0208, a setup error that was corrected by rebuilding.
- **H-R1** PASS: no probe in any seam; no Public identity.
- **H-R2a / H-R2b** PASS: «إنشاء فيديو» is offered for R (TC 1 – 7: A's voice, QANDEEL's voice and analysis) and for P
  (TC 1 – 5).
- **H-R3 / V-c** PASS: the USER and QANDEEL tracks each have 15 / 15 tones, with spreads of 0.02 ms and 0.00 ms. The
  container is clean (no metadata box, times zero, faststart).
- **Spec, preserved:** H.264 Main@4.0, 720×1280, 30 fps, AAC-LC 48 kHz mono, 69.2 s (67 s + the 2 s end scene).
- **H-R4a / V-b** PASS: the player references match the delivered video at 7 distinct instants (minimum SSIM(Y) 0.99097).
- **H-R4b** PASS: after the post-call rename every moment keeps its names.
- **H-R4c** PASS: the video made after the rename equals the first (SSIM 1.000000 over every frame).
- **Arabic legibility, V-b names: PARTIAL.** «أحمد» is drawn, correctly joined and legible, from about 40 s. «المدير»,
  and the alias «مديري في الشغل» (served from TC 6 as the contract says), are not drawn in any of the 7 sampled frames,
  because the scene focuses Ahmed there. The COSMOS drawing is unchanged by decision.
- **H-R6a / H-R6b** PASS: saved (SAVED_TO_DEVICE) and shared (HANDED_TO_SHARE_SHEET) from one working copy, with one
  export set.
- **H-R7** PASS: the sheet shows the not-open notice and offers no publish press. The path to the closed gate is
  verify-0208 T-DB-06.
- **H-R10a** PASS: a press during a call is refused with LIVE_CALL, and nothing is created. With only an ACTIVE call row
  in the database and the client signal idle, the press ends as n=FAILED, and still nothing is created (INFO).
- **H-R10b** PASS: a call during the export cancels it, and the folder has 0 files. PSS was 245,293 → 301,006 KB, against a
  baseline export of 48 s, peak 346,510 KB, +0.0 °C.
- **H-R10c NOT TESTED** on the device: no upload is reachable while the Public gate is closed. Its server path is
  verify-0207 U1 / U2 and verify-0208 T-DB-06 / T-DB-10b.
- **H-R9** PASS: the log carries no path, bearer, id or content.
- **H-R8** PASS: ERASED, with every footprint count 0. The resume script's own call failed ("facts: command not found"),
  so the same `db-facts erase` was run by hand. It is the account's only erasure.
- **Observation:** the export's progress value reaches only 10 before READY (24 s at 0, then 1 … 10 in 16 s). It is not
  changed here.

**V-d (raw against sanitized `sha256(mdat)`) is not possible on the device.** The sanitizer rewrites the one ready file
in place after faststart, so no raw copy exists, and a release build is not debuggable. It is not PASS. A simulated call
is not a real call, and the real call stays AC-R5. iOS is NOT TESTED: there is no simulator on Windows, and macOS CI is
not authorized.

CP2-B is not closed. Nothing is pushed or merged.

### 23.24 FINAL CORRECTION AND TARGETED VALIDATION, F-1 … F-7 (2026-12-01; LOCAL COMMITS ONLY — NOT PUSHED, NOT MERGED, NOT EFFECTIVE)

**The Product Owner's authorization ("S8B-07 CP2-B — FINAL CORRECTION AND TARGETED VALIDATION", PO APPROVED; local
correction and validation only).** Push, CI rerun, merge, deployment, hosting, paid AI or paid resources, `PUB-GATE`,
Stage 9, CP3, `INTEL-SEMANTIC-REVIEW-01` and S8B-08 stay NOT AUTHORIZED. No approved decision is re-opened. Local commits
`fa4aaaad` and `ed0fadb5` (mobile only; no migration, API, engine, Video Writer, sanitizer or quality change).

**F-1, the closed Public gate on the sheet.**
- The Copy Gate row is APPROVED in the Product Owner's own wording and the Copy Gate is CLOSED again:
  «النشر في العالم العام غير متاح حاليًا.» / "Publishing in Public World is not available right now." It replaces the
  PROPOSED row of §23.23.
- While the hint says `PUBLIC_PUBLICATION_NOT_OPEN`, the publish act stays VISIBLE as a disabled button («نشر في العالم
  العام», accessible state disabled, its name carrying the approved line), with the line under it. A press does nothing:
  no confirmation, no package, no upload. No `PUB-GATE` and no redesign.
- **Found on HONOR and corrected (`ed0fadb5`).** The controller offered the live act whenever a PUBLISH package row
  existed, even with the gate closed: a Replay whose PUBLISH package an earlier preparation left (here the H-R10c run)
  showed the live act again. Now a closed gate always gives the disabled act, beside such a row too, and `publish()`
  itself does nothing unless the act is offered. An already `PUBLISHED` video keeps its withdrawal.
- **RTL (the Product Owner's note, 2026-12-01).** In Arabic every line and act of the sheet and of the creating panel now
  starts from the right edge (`readerSide`, as the Replay entry does), and the preview sits on the right. English is
  unchanged.
- Mobile tests: the approved row; the disabled act and the press; the left-over PUBLISH package; the withdrawal kept; the
  RTL alignment. The left-over-package test and the RTL test fail on the previous code (in-place revert, restored).
- HONOR (APK built from `ed0fadb5`, sha256 `3a7c58f9…`), on the Replay whose PUBLISH package the H-R10c run left:
  - in Arabic (the proof app's own locale), the sheet reads from the right and the act is shown disabled (`enabled=false`)
    with «النشر في العالم العام غير متاح حاليًا.»;
  - in English, the act is disabled with "Publishing in Public World is not available right now.", and the layout is
    unchanged;
  - in both, a press gives no confirmation and leaves the state unchanged, and the package rows are identical before and
    after.

**F-2, the historical Arabic names in the video (world v4).** The test world was corrected and nothing in the focus or
drawing rules, COSMOS or Golden S3-R2 changed. A seventh-moment exchange («وكمان الشغل كتير الأيام دي.») establishes a
new Thread («الشغل») by an explicit focus shift, so the camera moves on naturally and the alias's Thread is in view.
- The names the creator reads: «المدير» (grounding) at TC 1 – 5; «أحمد» from TC 3; at TC 6 – 7 «الشغل», the alias
  «مديري في الشغل» (USER_ALIAS) and «أحمد».
- Frames: at 41 s «المدير» is drawn, the same in the player and the video. From 43 s to 59 s only «أحمد», and frames
  1799 / 1800 carry no alias. From 60 s (TC 6) the alias appears. At 61 s it is cut at the edge while the camera moves,
  the same in both. At 62, 64 and 65 s and in the closing hold «مديري في الشغل», «أحمد» and «الشغل» are drawn in full,
  joined, right to left and legible.
- The player equals the video: V-b 35 / 35 instants every 2 s, min SSIM(Y) 0.98516 (reported apart from the names).
- After a post-call rename the Replay's names are unchanged (H-R4b PASS) and a new video equals the first (H-R4c, SSIM
  1.000000).

**F-3, V-d on HONOR: PASS.** A proof build only (separate package; the hook copied in at build time and removed by git
at exit, the removal checked) logged read-only digests of the one ready file immediately before and after
`ExportSanitizer.apply`. No byte was written, no copy was kept, and the production sanitizer and engine are unchanged.
- AFTER equals the delivered Gallery file: 42 boxes, 4,502,515 bytes.
- The length and the box layout are unchanged.
- `sha256(mdat)` is the same before and after, at the same offset and size: `46e6ecb4c44b30e00a7874d6576b6266dfd7439658c9ea6cbd83ceb5ccbe4bb2`,
  4,476,066 bytes at 26,449.
- Every timing and sample table and both decoder configurations are byte-identical (avcC, colr, stts, stss, stsz, stsc,
  co64, esds).
- Only allowed boxes changed (times, handler names, `meta` → `free`).
- The host comparison passes its self-test and fails on one flipped `mdat` byte.

**F-4, the export percentage (user app).** The percentage was counted on drawn frames only, so a video of repeated frames
stopped near 10. It now counts every encoded frame, capped at 99 until READY (`fa4aaaad`; no fake value; no engine,
Writer, sanitizer or quality change). HONOR: 0 → 4 → … → 98 in steady steps, then READY; the export took 61 s.

**F-5, H-R10c on HONOR: PASS (with a declared stand-in).** The proof scene alone reads the hint's publish as AVAILABLE on
the client, to reach the real upload. Every server path is production's and the gate stays closed. The call is the
proof's simulated call.
- The call stopped the running upload in 18 ms, with the notice «توقف الرفع بسبب المكالمة.».
- The upload went back to RESERVED with no media, and nothing was published.
- The stopped attempt's key was erased 6 s after it became claimable, and the store holds no object.
- After the reservation expired, the upload is `EXPIRED` (04:38:17 UTC), every key is erased, no object is in the store and no upload is live: the cleanup is complete.
- **Observation for the Product Owner:** the key was stamped `late` at its erasure (6 s after claimable). This is the
  §23.17 finding again; it is recorded here and is not admitted as an item.

**F-6, the canonical acceptance matrix.**
| ID | Acceptance | Status |
|---|---|---|
| AC-R1 | the two original voices, for the whole call and for a contiguous part | PASS (whole: V-c USER 15 / 15, QANDEEL 15 / 15; the contiguous part TC 1 – 5, exported, saved and pulled on HONOR: USER 15 / 15, QANDEEL 15 / 15, spreads 0.02 / 0.00 ms) |
| AC-R2 | the analysis and the historical names, the same in the player and the video | PASS (F-2; V-b 35 / 35) |
| AC-R3a | save, share and the publish path up to the closed gate | PASS (H-R6a / b; F-1; H-R10c; verify-0208 T-DB-06) |
| AC-R3b | real publication (Stage 9) | DEFERRED — PO APPROVED / NOT TESTED |
| AC-R4 | real authorization, no bypass | PASS (H-R1; production seams; no probe) |
| AC-R5 | `QANDEEL-REAL-EXPERIENCE-01` | NOT STARTED (never PASS here) |
| AC-R6 | live-call priority | PASS for the simulated call (H-R10a / b / c); a real call stays AC-R5 |

**F-7.** The review package lists 0208, its verifier, the `productionSeam` helper, every re-anchor diff and the affected
tests. No test was rebuilt or weakened, and no timeout or acceptance condition changed.

**Re-runs (targeted, on `ed0fadb5`).**
- HONOR: F-1 in Arabic and English, and AC-R1 for the contiguous part, on `ed0fadb5`. F-2, F-3, F-4, F-5, V-b and V-c ran on `fa4aaaad` (APK `93f6ee9a…`); `ed0fadb5` changes only the offer of the publish act and the alignment of the sheet.
- Mobile Replay suites: 314 / 314 (replay-video, distribution, player, export, COSMOS, entry). `tsc` and eslint are
  clean.
- Root contracts: `s8b-07-cp2a2` 15 / 15, `lang-01` 13 / 13, `s7-05` 23 / 23, `s8b-07-cp2a1` 8 / 8.
- The environmental failures of §23.23 stay recorded as they were: Redis, `psql`, the Windows clock, and timeouts under
  parallel load. No CI exception is granted.

**Setup notes.** The v3 HONOR database was dropped by the setup script (its evidence was already saved), and the local
store was emptied before world v4 was seeded. The run scripts never tap «إغلاق وحذف النسخة من التطبيق» (it lies below the safe tap band); the app is stopped instead, and the working copy goes at its own deadline. The physical iPhone stays NOT TESTED.

**Continuity.** Every carried item is unchanged in owner and status:
- S9-01 A-1 … A-12 and gate B;
- C-1, `PUB-SEL-01`, G-2 / `REPLAY-PUB-01`;
- Credits;
- Stage 9 erasure;
- privacy;
- idea clusters;
- `QANDEEL-REAL-EXPERIENCE-01`;
- `INTEL-SEMANTIC-REVIEW-01`;
- HONOR-CORR-01;
- MOB-06, VIS-02, CI-04 / 06, REPLAY-LIM-01;
- AUTH-SUBJ-01 / PRIV-06, ACCT-01 / 03, PROD-11 / 12;
- physical iOS;
- concurrent real calls;
- latency targets;
- CP3;
- S8B-08.

Nothing is closed without proof, and nothing is added.

CP2-B is not closed. Nothing is pushed or merged.

### 23.25 The Product Owner's acceptance and push authorization (2026-12-01; PUSHED TO DRAFT PR #420 — NOT MERGED, NOT CLOSED)

**The Product Owner's decision ("S8B-07 CP2-B — PO ACCEPTANCE AND PUSH AUTHORIZATION", PO APPROVED).** Merge, deployment,
hosting, paid resources and the start of any new phase stay NOT AUTHORIZED. Merge happens only on the Product Owner's
explicit «ادمج».

**Engineering acceptance.** The Product Owner accepted:
- F-1 … F-7 (§23.24);
- the closed Copy Gate;
- the RTL correction;
- the Arabic historical names;
- the percentage fix;
- V-b 35 / 35;
- V-c for both voices, the whole call and the contiguous part;
- V-d by the direct proof on HONOR;
- the corrected acceptance matrix.

H-R10c is accepted as a limited local engineering proof, bounded by the simulated call and the declared stand-in. VIS-02
is updated with the accepted proofs, and no unproven scope is closed: it stays `OPEN — UNASSIGNED` (backlog progress note).

**The `late` stamp (§23.17, §23.24).** The Product Owner's disposition: LOW, `DEFERRED — OWNED — NON-BLOCKING`.
- It was checked first that no backlog item covered the observation. It is admitted as `QAN-BL-REPLAY-ERASE-01`, owned by
  `Stage 9 — Economy + Launch Closure (release-readiness gate)` for review within its cleanup and publishing work.
- The earlier and current evidence is kept.
- There is no further investigation, no code change and no re-test for it now.
- It blocks no push, merge, CP2-B engineering closure or later task, and it is not a release blocker of its own unless a
  real functional or security defect is found.

**The push.**
- One push of every approved local commit to Draft PR #420. The PR stays open for review.
- The full local test cycle was not repeated before the push, because this change only records the acceptance (the
  Product Owner's instruction). The governance contract was run for the backlog change.
- GitHub CI runs under the project's usual gates. A failure is diagnosed from GitHub's logs first, and a real Qandeel
  defect inside the scope is fixed. A failure proven environmental is brought to the Product Owner with its evidence,
  under the approved exception policy. No test is weakened.

**Continuity.** Every carried commitment is unchanged and none is started:
- Stage 9, `QAN-BL-REPLAY-S9-01` A-1 … A-12 and gate B;
- G-2 and AC-R3b;
- C-1 and `PUB-SEL-01`;
- `QANDEEL-REAL-EXPERIENCE-01`;
- `INTEL-SEMANTIC-REVIEW-01`;
- HONOR-CORR-01;
- physical iOS;
- real concurrent calls;
- operational isolation (`QAN-BL-PROD-12`);
- MOB-06 and the other open items;
- CP3 and S8B-08.

CP2-B is not closed, and S8B-07 is not closed.

### 23.26 Consolidated CI correction and targeted revalidation (2026-12-01; ONE CORRECTIVE PUSH TO DRAFT PR #420 — NOT MERGED, NOT CLOSED)

**The Product Owner's directive ("S8B-07 CP2-B — CONSOLIDATED CI CORRECTION & TARGETED REVALIDATION", PO AUTHORIZED).**
- Correct what failed on `79b74467` (§23.25's push) in one consolidated corrective push.
- Keep every successful gate's evidence, and re-run nothing that the change cannot reach.
- Not authorized: merge, deployment, hosting, paid resources, weakening a test, re-engineering CI, a new phase.

**FIX-1 — API CI (run `46581643285`, job `142417501557`): two H2 findings of the verifier hazard scanner in
`database/verify-migration-0208.mjs`.**
- **What H2 is.** A runtime call whose refusal is caught without a SAVEPOINT. A later statement could then run on an
  ABORTED connection and report a false result.
- Both findings were real hazards in the verifier, not in the product, and both are removed.
- **T-DB-10d (the `.catch` fallback).**
  - The person's own Public draft was created through `public.start_own_public_experience_draft_v1`, with a catch that
    fell back to the private function.
  - The fallback is removed. The scenario now uses only the one public entry the person holds (`0143` grants it to
    `authenticated`).
  - A refusal fails the scenario, so nothing is silently swallowed.
- **`renameAs` (the `try … finally` around the rename).** The rename runs on its own connection in AUTOCOMMIT. The
  statement is therefore its own transaction: a refusal (55P03 or any other) is rolled back by the server and never leaves
  the connection ABORTED (25P02). This is now proven on every call, not assumed:
  - the connection is idle before the rename (the protocol's ReadyForQuery status `I`);
  - the role reset runs after it, which an ABORTED connection would refuse;
  - the status read after that round trip is `I` again, never `E`. It is read after the next round trip because a
    status read at once after a refusal still shows the state before it;
  - the refusal itself is re-thrown unchanged, so every caller still sees every error code.
- **Kept unchanged:** the 55P03 proof, the concurrency scenarios, the conversation's priority, the historical evidence and
  the bounded retry. The hazard scanner and its contract are not touched.
- **Local evidence (PostgreSQL 17, an isolated cluster):**
  - `node database/verifier-hazards.mjs`: 0 findings;
  - the hazard contract (`database/tests/verifier-hazard-contract-v1.test.mjs`): 33 / 33;
  - `verify-migration-0208.mjs` on a fresh database carrying every migration: 29 / 29 PASS. That run had 40 concurrent
    renames, 0 retried, 0 deadlocks and 0 renames that gave way, and T-DB-08b's 55P03 path ran through the new assertions;
  - `npm run verify:him-measurement-preflight` (the CI step that failed): exit 0.

**FIX-2 — iOS Replay gate (run `46581643155`): no product defect; the known harness class `QAN-BL-CI-06`.** iPhone 17
English (job `142417397254`) passed every case.
- **iPhone 17 Arabic (job `142417396844`): J-SAVED-LINE, J-OPEN-ACTION, J-OPENS-SAVED and C-SEEK-PLAYING NOT TESTED.**
  - The tap on the proof chooser's journey choice completed in Maestro, but the conversation never opened. The screenshot
    and the UI tree still show the chooser, with no error.
  - That is `QAN-BL-CI-06` case 2, a first tap not delivered.
  - No file this slice changed reaches the chooser or the conversation path.
  - The same cases passed in Arabic on `b8021406` (run `46447416787`, job `141948438949`) and on `8fd20dfd` (run
    `46421953218`, job `141859630831`). They passed in English on `79b74467` itself.
- **iPhone SE (job `142417397353`) and iPhone 17 Arabic: C-SEEK-PLAYING NOT TESTED.**
  - This is `QAN-BL-CI-06` case 1: a slow accessibility snapshot delays the touch past the playing window.
  - The J cases passed on SE.
- **No tool fix.**
  - `QAN-BL-CI-06`'s rules forbid a hidden retry, an added wait or a raised timeout, so the harness is not changed.
  - NOT TESTED is not PASS. These cases are proven again only by the gate's own run on the corrected head.

**World gate (run `46581643231`, finished; not cancelled): no COSMOS change; the known Maestro tap class
(`QAN-BL-CI-04` / `QAN-BL-CI-06` case 2).**
- iPhone 17 Arabic (job `142417609379`) and iPhone SE (job `142417609427`) passed.
- iPhone 17 English (job `142417609452`) failed:
  - p-door's tap on the Analysis door completed, but the timeline rail never appeared; the screenshot shows the
    conversation unchanged;
  - st-worlds' timed wait for the fixture World failed;
  - so nine cases are NOT TESTED: P-TAP-RAIL, P-TAP, F1-RESOLVED, P-PAN, P-PAN-RAIL, S-TAP, S-EXPANDED, S-SOURCES and
    S-CONV-ENTRY;
  - S-FAR-TAP, S-LAND, U-TAP, U-LAND, S-EMPTY, U-EMPTY and P-LAND passed in the same job, where a later door tap opened
    Personal.
- The same cell passed on `8fd20dfd` (run `46421953229`) and failed on `b8021406` (run `46447416751`) with different
  cases. That is a flaky tap, not COSMOS, and COSMOS is not reopened.

**Gate impact, `79b74467` → the corrected head.** The delta is `database/verify-migration-0208.mjs` plus this record
and the two locators. The backlog is deliberately not edited: a database test reads it, so editing it would re-run Mobile
CI's contract gate for prose.
- **API CI:** RUN (`DELTA_TOUCHES_GATE`); it is the gate that failed.
- **Mobile CI:** the contract gate is CARRY_FORWARD under VAL-01, which re-runs only the root contracts that read the
  changed paths. The native binary is not rebuilt.
- **World gate:** runs FULL by its own rule.
  - Its impact planner answers NOT_AFFECTED for the delta.
  - Exact-input evidence, though, needs an ancestor run where every cell passed.
  - The only one is `8fd20dfd`, and protected mobile surfaces changed after it.
- **Path-triggered, with no carry-forward of their own:** the iOS Replay gate, the iOS Targeted Gate and the two native
  test workflows start again, because the pull request's cumulative paths reach them.
- Nothing is re-run by hand, and no workflow is changed.
- Each result is tied to the head it ran on. A gate that did not run on the corrected head is not called PASS there.

**Backlog.** No item is admitted, changed or closed. These occurrences belong to `QAN-BL-CI-06` (owner `CI-IOS-01`) and
`QAN-BL-CI-04`, whose status, owner and severity are unchanged.

**Continuity.** Every commitment carried in §23.25 is unchanged and none is started. CP2-B is not closed, and S8B-07 is not
closed.

### 23.27 Merge (2026-12-01): CP2-B's engineering scope MERGED through PR #420 as `9820c4e9`, with the Product Owner's two scoped exceptions; BG-08 / BG-09 reconciled; S8B-07 NOT CLOSED

*Recorded after the merge, in the preparation change of `QANDEEL-REAL-EXPERIENCE-01`, as the Product Owner's execution
authorization of 2026-12-01 asked: "reconcile BG-08 / BG-09, the Project Map, the Current State, the Replay execution
record and the canonical backlog against the actual merge", with no standalone documentation push and no CI cycle run
for the reconciliation. This section binds over §23 – §23.26 where it differs; the earlier text is kept as written.*

- **Merged:** PR #420, accepted head `e8d4dfdc` (the corrective push of §23.26), reviewed base `06c6398b`, as
  `9820c4e95d9fd40cf963450aeef385555180fe02` on `main` (2026-12-01 10:39:37 Z). The merge commit's tree is identical to the accepted head's.
  The Product Owner authorized the merge explicitly, and ChatGPT performed it; the authorization and its exceptions
  are the exception record on the pull request (issue comment 7308510661). The merge is **engineering-only**: not
  product acceptance, not production readiness, not deployment, hosting, paid resources, or permission to open any gate.
- **The exact-head results on `e8d4dfdc`, preserved as they are.**
  - PASS: API CI `46602831845`; Mobile CI `46602831969` (change-aware); the iOS Targeted Gate `46602831901`; the
    S8B-06 native call tests `46602831783`; the iOS World gate `46602831965` on all three devices (no World exception).
  - **EX-1 — the iOS Replay gate `46602831787` (red).** iPhone 17 Arabic PASS. iPhone 17 English: J-SAVED-LINE,
    J-OPEN-ACTION and J-OPENS-SAVED **NOT TESTED**, because the entry / choose-part tap did not take; the equivalent
    predecessor `79b74467` iPhone 17 English job `142417397254` passed them. iPhone SE: C-SEEK-PLAYING **NOT TESTED**,
    because Maestro delivered taps outside the test's precondition (the observed seeks landed at 5.6 s and 20.2 s and
    playback completed continuously; job `142488098750`); the earlier CP2-B run `46365344169` reported a PASS on
    retry, which is not exact-head device proof. These cases stay NOT TESTED on this head; `QAN-BL-CI-04` and
    `QAN-BL-CI-06` stay open; physical iOS touch and audio evidence stays mandatory. No weakening, no rerun.
  - **EX-2 — the Replay export native tests `46602831963` (red).** The simulator job `142488097698` failed
    `testChrmHoldsOnlyAChromaLocationAsCoreMediaReadsIt` (the writer's finish reported "no end of stream"; the
    following assertion had nothing to commit). The same test passed on the predecessor job `142417397356` (25 / 25,
    zero failures). The macOS host and Kotlin jobs passed on the accepted head. The compare `79b74467...e8d4dfdc`
    changed only the database verifier and three documents: no writer, native test or product code. The evidence
    supports a scoped acceptance of an intermittent simulator failure, not a proven root cause and not a physical-device
    PASS. It is recorded as **unresolved simulator / native writer validation**: a real iPhone hardware export, its sync,
    heat / memory and completion proof are mandatory before production. The red job is not represented as green.
- **The push runs on the merge commit itself** (API CI `46628800533`, Mobile CI `46628800520`, the native export
  tests `46628800529`, the Targeted Gate `46628800572`, the World gate `46628800499`) were started by GitHub on the
  push to `main`, not by this reconciliation. They were in progress when this section was written, were not waited
  for, and are not part of the acceptance above; a later reader may record them in a dated addendum, without a rerun.
- **What the merge does not do.** It does not close CP2-B's acceptance matrix: AC-R5 (`QANDEEL-REAL-EXPERIENCE-01`),
  AC-R3b (Stage 9: `PUBLISHED`, another account, withdrawal after a real publication), a real call, and the physical
  iPhone stay NOT TESTED. Migrations `0207` and `0208` are merged, not hosted. `REPLAY_AUDIO_DISTRIBUTION` is not
  opened in any production environment. The Public publication gate stays closed (N-1-B). Every production release
  blocker is preserved, with `QAN-BL-INTEL-07`, `QAN-BL-VOICE-10`, HONOR-CORR-01 and its unresolved findings, and the
  mandatory physical iPhone validation. CP3, S8B-08, `INTEL-SEMANTIC-REVIEW-01` and Stage 9 / PUB-GATE are not started.
- **BG-08:** reconciled in the Backlog's change log under "S8B-07 CP2-B — merged". The merge admits no item and closes
  none. The items CP2-B admitted on the Draft PR are effective from this merge, with their recorded owners and statuses:
  `QAN-BL-REPLAY-PUB-01` (HIGH), `QAN-BL-REPLAY-LIM-01` (MEDIUM), `QAN-BL-CI-06` (MEDIUM, owner `CI-IOS-01`),
  `QAN-BL-REPLAY-S9-01` (HIGH, Stage 9) and `QAN-BL-REPLAY-ERASE-01` (LOW, Stage 9, non-blocking); `QAN-BL-VIS-02`
  stays `OPEN — UNASSIGNED`; the two exceptions are inside CP2-B's own scope and are not items, since their classes are
  already `QAN-BL-CI-04` / `QAN-BL-CI-06` (EX-1) and the mandatory physical-iPhone requirement (EX-2). The candidates
  `REPLAY-DIST-01` and `PUB-SEL-01` are merged as canonical authority.
- **BG-09:** CP2-B is **MERGED (engineering scope) — NOT CLOSED**; it is not called CLOSED / FROZEN while AC-R5 and
  AC-R3b are open. S8B-07 is not closed.
- **Next, under its own authorization:** `QANDEEL-REAL-EXPERIENCE-01` (Project Map §5), the Product Owner's
  unrestricted real experience of QANDEEL on merged `main`, with real providers, on the physical HONOR, followed by one
  consolidated factual report. Its results never convert a NOT TESTED or failed CI result above into PASS.
