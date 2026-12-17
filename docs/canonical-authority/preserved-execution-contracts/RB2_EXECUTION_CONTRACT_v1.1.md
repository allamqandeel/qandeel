# RB-2 — Historical Analysis Availability: Final Execution Contract v1.1 (PROPOSED, NOT AUTHORIZED)

**Date:** 2026-11-23
**Supersedes:** `RB2_EXECUTION_CONTRACT_v1.0.md` (sha256 `c471001c…`, kept unchanged) under the PO review "PO Review: RB-2 Contract v1.0" (2026-11-23): architecture accepted as a direction; execution **not** approved; corrections C1–C4 and the additional requirements mandated.
**Baseline:** `main` at `5ce3a70c` (merge of PR #404). Every locator in this file was re-verified against that commit with `git show 5ce3a70c:<path>`.
**Status:** `PROPOSED v1.1 — AWAITING PO DECISIONS D-RB2-1 … D-RB2-9 (updated) — NOT APPROVED FOR EXECUTION`.
**Method:** reading only. No SQL, migration, code, PR, CI run, device run, deployment or merge. The docs branch `origin/docs/post-replay-gap-map-2026-11-23` was fetched (read-only) for §12. The local commit `ab132099` is untouched and remains separate.

**Tags.** **[PROVEN]** established by code reading or an existing measured proof, with locator · **[MEASURED-ONCE]** one local run, not a bound · **[ASSUMPTION]** relied on and not established · **[PROPOSED]** a design choice · **[NOT CERTIFIED]** present in the design but refused by every certified consumer until separately proven.

---

## 1. v1.0 → v1.1 correction table

| # | v1.0 statement | Defect (PO review) | v1.1 correction | Section |
|---|---|---|---|---|
| C1-a | `IN_RECORDING` placement `ceil((D − created_at)(1+ρ))` listed as a certified placement under A-2 (ρ = 200 ppm) and A-3 | A-2 and A-3 are not guarantees; an estimated in-recording position was classified as safe | Placements are **tiered by the assumptions they need**. `IN_RECORDING` becomes **Tier 2 — [NOT CERTIFIED]**: the server may compute it, but no certified consumer may reveal at it until a measured drift bound exists. The certified fallback is the next **Tier 1** boundary (a later run's start or a later text item's start) or `AFTER_LAST` | §5 |
| C1-b | A-3 "accepted with a monitor" | Not a guarantee either | Tier 1 (`RUN_START`, `ITEM_START`) rests on A-3 only. Three PO options: (a) A-3 declared and **detected** by the ledger's own monotonic chain, (b) a clock-free Tier 1 through transaction-visibility marks (touches an S8B-05 table; named, not recommended now), (c) Tier 0 only. The product consequence of each is stated plainly | §5.3, D-RB2-2 |
| C2 | U-A "held mode" drew the scope's **opening** knowledge throughout unestablished audio | A RANGE's opening knowledge is itself a Replay-snapshot fact, not proven historically available at the range start | U-A **withdrawn**. New recommendation **U-N: the neutral, analysis-free stage** (`emptyReplayStage()`, already in `ReplayCosmosWorld.tsx:64`) for the whole scope of any non-`RECORDED` certified Replay; no opening knowledge, no snapshot knowledge, no camera target. U-B (no map at all) compared and kept as the alternative | §7, D-RB2-3 |
| C3-a | Server placement `AFTER_LAST` and the states were to reach the timeline through `availableAtMs: number \| null`, where `null` means "unrecorded → guards only" | A recorded `AFTER_LAST` carried as `null` would fall back to the speech guards and reveal **during** the audio | **Typed placement end to end.** The timeline input gains a discriminated `availability` (`RECORDED{atMs}` / `AFTER_END` / `UNRECORDED`) and a `mode` (`CERTIFIED` / `ENGINEERING_PREVIEW`); `AFTER_END` maps to `+∞` explicitly and is listed in `afterEnd`; `CERTIFIED` **refuses** any `UNRECORDED` input. `null` no longer exists on the certified path | §6 |
| C3-b | No negative test for `AFTER_LAST` | — | New negative tests N-01 … N-04: `AFTER_LAST` cannot reveal in the last audio frame or earlier; a planted `null` conversion, a planted `endMs − 1`, and a planted "guards-only in CERTIFIED" each fail | §11 |
| C4-a | Recorder: "one row per transaction" by `ON CONFLICT DO NOTHING` on the `through` key; `from` from "the first firing's OLD" | A deferred `FOR EACH ROW` trigger fires **once per clock UPDATE event**; one semantic transaction UPDATEs the clock **several times** (CU commit, then N same-SP reservations); the conflict key does not reconcile different `from` positions | Recorder redesigned to be **firing-order independent**: `from` := the Session's latest ledger row's `through` (contiguity **by construction**), the coverage marker from `OLD.current_sp IS NULL`, an explicit "already recorded in this transaction" check instead of `ON CONFLICT`, and an integrity RAISE (abort) on any non-monotone state. Focused real-PostgreSQL tests A-01 … A-07 demonstrate the multi-UPDATE reality and prove the invariant | §4.2, §11 |
| C4-b | P-01: "`trigger_at` ≤ every in-transaction `clock_timestamp()`" | Inverted: the deferred trigger fires at COMMIT, **after** every statement of the transaction | P-01 now asserts `trigger_at ≥ max(in-transaction clock_timestamp())` **and** `trigger_at < first-visible` | §11 P-01 |
| R-1 | §1.1 and §4.4 cited `presentation-clock.ts:333, :246-396, :307-315, :367-390` and `timeline.ts:123, :135, :138, :150` | Offsets of a concatenated read, not of `main` | Corrected: `REPLAY_STAGE_AUDIO_LAG_MS` `:147`; `replayPresentationClock` `:60`; `at()` `:121`; `placeAt()` `:130`; `replayStageTime` `:187-204` (`FOLLOWING` `:179`, `presents` `:197`, the `AUDIO` return `:203`); `replayExportAudio` `:207`; `availableAtMs: null` `:73, :102`; `timeline.ts` guard `:121-122`, `initialOrdinal` `:133`, `afterEnd` `:134`, ceil `:137`, `availabilityEstablished` `:149`; `ReplayCosmosWorld.tsx` `:134, :138-139`, `emptyReplayStage` `:64` | throughout |
| R-2 | "Identical availability decisions in the app and the MP4" | Must not read as production-proven | Marked **FUTURE CP2-A EXPORT PROOF**: one caller today by construction; the export does not exist on `main` | §9 |
| R-3 | Separate availability GET proposed without an identity binding | Stale or mismatched answers possible | The answer is **bound** to `replayId`, `versionId`, `revision`, the V2 `source_window_binding_digest` (V1: null) and a **presentation-map digest** the phone recomputes from the map it holds; any mismatch refuses the binding; `Cache-Control: no-store` | §8 |
| R-4 | "A ledger write failure aborts the semantic commit" (P-3) recommended without a durability review | — | Reviewed against live conversation durability: the user's message and the reply are persisted and COMPLETED **before** the semantic chain commits (audit B §2 **[PROVEN]**); an abort loses the exchange's analysis, never its content; the failure classes are enumerated; kept, with the enumerated mitigations | §10 |
| R-5 | §10 proposed project-map lines independently | Duplicates the register on `docs/post-replay-gap-map-2026-11-23` | Reconciled: RB-2's locator changes are **amendments to that register's R1 row and its three locators**, made in the same change at execution; the register's "PR #404 NOT MERGED" lines are that branch owner's reconciliation, not RB-2's | §12 |
| R-6 | — | `ab132099` | Stays on `replay/replay-cosmos-01`, unpushed; RB-2 branches from `main`; nothing of it is carried | §12 |

Unchanged from v1.0 and carried by reference: §1 anti-duplication findings (re-verified at `5ce3a70c`), §2 missing capability, §3 five instants and the observation authority, §4.1 ledger posture, §4.3 controlled amendments, §6 interfaces to RB-3/RB-4/RB-5/HOSTED-DEPLOY-01/CP2-A, §8 risks (now with the tier consequences), §11 assumption list (now §13).

---

## 2. What is reused, unchanged (no re-investigation)

- RB-1 clock (`replayPresentationClock`, `replayStageTime`, `replayExportAudio`), FC-0 (`REPLAY_STAGE_AUDIO_LAG_MS = 300`, `presentation-clock.ts:147`), the COSMOS renderer and camera plan, the HONOR speaker criterion, the iOS exception scoped to the PR #404 merge, the first-tap deferral, the end-of-Replay options E-0 … E-2s. **No FC-0 or HONOR test is repeated.**
- The timeline's guard `max(available, windowStart, completeAt, previous)` (`timeline.ts:121-122`) and the causal ceil (`:137`) stay byte-identical; v1.1 changes only **what feeds `available`** and adds a refusal in `CERTIFIED` mode.
- Audit I §3 (ledger posture, cascade erasure, grants), R2 §3 (observation authority, running max, states), audit B (five clocks), the rb2-timing measurement.

---

## 3. Temporal authority (unchanged; one assertion corrected)

The authority is the **visibility-verified observation** `observed_at`: a statement whose snapshot can see the ledger row reads `clock_timestamp()` after the snapshot, so `observed_at ≥ T_vis` **[PROVEN by MVCC; demonstrated E1–E3, E7, E8 MEASURED-ONCE]**. `trigger_at` is a **lower bound only**, taken at COMMIT time *after every statement of the transaction* and *before* the commit record and visibility: `max(in-transaction clock_timestamp()) ≤ trigger_at < T_vis` (the first inequality is the corrected P-01). Nothing is ever disclosed at `trigger_at`, at a `created_at`, at a version's `created_at`, at an export request or at a projection rebuild (none of which touches the Session clock, `0103:499`, `0195:871` **[PROVEN]**).

`D(TC) = max{ observed_at(X) : X in the Session's ledger prefix with through ≤ (TC, s) }` — a running max, monotone in TC, coarse on purpose (late for earlier parts, never early).

---

## 4. Data model — `0201` corrected (C4)

### 4.1 Objects (unchanged from v1.0 §4.1 except the recorder)

Table `public.session_semantic_commit_instants (session_id, user_id, from_sp NULL, from_event_sequence, through_sp, through_event_sequence, covers_from_sp1 boolean, trigger_at, observed_at NULL)`, PK `(session_id, through_sp, through_event_sequence)`, FK `conversation_sessions (id, user_id) ON DELETE CASCADE`; append-only guard admitting DELETE only under the 0130 erasure authorization and UPDATE only of `observed_at` from NULL to non-NULL; observer and sweeper `server_*` functions executable by `service_role` only; posture as audit I §3.1. **New column** `covers_from_sp1` replaces the implicit "a row with `from_sp IS NULL` exists" marker, so coverage is explicit and order-robust (§4.2).

### 4.2 The recorder, firing-order independent [PROPOSED]

**The fact the PO asked to demonstrate.** One semantic transaction UPDATEs `session_semantic_clocks` **more than once** **[PROVEN by code reading]**: the CU coordinator moves the clock to the new SP (`0191:849`, `SET current_sp = last_sp, same_sp_event_sequence = 0`) and then every capture inside the same transaction reserves a same-SP sequence through `reserve_session_same_sp_event_v1` (`0065:199-224`, `UPDATE … +1`), called by the coordinators and by `historical_capture_begin_v1` (`0072:792-884`). A text exchange therefore produces **1 + N** row-update events; a deferred `FOR EACH ROW` constraint trigger queues **1 + N** firings, each with its own `OLD` / `NEW`, all executed at COMMIT. v1.0's "first firing's OLD + ON CONFLICT on the through key" relied on (i) queue-order firing and (ii) every firing computing the same `through`; (ii) holds (each firing SELECTs the row's final state), (i) is PostgreSQL behaviour that v1.0 did not prove, and the PK conflict cannot reconcile two firings that computed different `from` values.

**Corrected recorder (per firing):**

1. `SELECT … INTO final_row FROM session_semantic_clocks WHERE session_id = NEW.session_id` — the row's **final** state in this transaction (same for every firing).
2. `IF final_row.current_sp IS NULL THEN RETURN NULL` (pre-SP(1) association: never projected, no row).
3. `SELECT … INTO latest FROM session_semantic_commit_instants WHERE session_id = … ORDER BY through_sp DESC, through_event_sequence DESC LIMIT 1 FOR UPDATE` — the Session's latest ledger row, **including a row inserted by an earlier firing of this same transaction** (own writes are visible).
4. `IF latest.through = final_row state THEN RETURN NULL` — **already recorded in this transaction**: the idempotence check that replaces `ON CONFLICT`.
5. `from := latest.through` if `latest` exists (**contiguity by construction**); otherwise `from := (NULL, 0)` and `covers_from_sp1 := (OLD.current_sp IS NULL)`; otherwise (`latest` absent and `OLD.current_sp IS NOT NULL`) this is the **deploy boundary** of a pre-existing Session: `from := (OLD.current_sp, OLD.same_sp_event_sequence)`, `covers_from_sp1 := false`.
6. Integrity: `IF NOT (from < final_row state) THEN RAISE 'SESSION_SEMANTIC_COMMIT_INSTANTS_INTEGRITY' USING ERRCODE = '55000'` (a no-op or backward move cannot reach here because a no-op transaction leaves `latest.through = final`; a backward clock is impossible under the row lock — the RAISE is a defensive abort, never a repair).
7. `INSERT … (from, through, covers_from_sp1, trigger_at = clock_timestamp())`.

**Why it no longer depends on firing order.** `through` and `from` are both derived from committed state and the row's final state, not from which event fired first. The only order-sensitive value is `covers_from_sp1` in step 5, and it is **fail-closed**: if a later firing (whose `OLD.current_sp = 1`) were processed before the SP(1) event, the Session would be recorded as *not* covered and classified `UNESTABLISHED` forever — never `RECORDED` wrongly. Queue-order firing is still **demonstrated** by A-02 (so that the fail-closed branch is shown not to occur), but safety does not rest on it.

**Why one row per transaction.** Step 4 makes the second and later firings no-ops. A savepoint rollback discards the queued events of the rolled-back subtransaction and its inserted row; the surviving firings compute `from` from the committed `latest` (unchanged) — exactly one row for the surviving final state (A-05). Two transactions on one Session are serialized by the clock row lock held to COMMIT, so step 3's `latest` is the previous holder's committed row (A-03).

**0150 / GUARD neutrality.** The RAISE in step 6 uses `55000`, never `40001` / `40P01`; no handler; no `EXECUTE`; no isolation change. `SELECT … FOR UPDATE` on the ledger row is on a table no application role can touch, so no retryable conflict can arise from it.

### 4.3 Observation and sweeper (unchanged)

`server_observe_session_semantic_commits_v1(p_session_id)` and `server_observe_unobserved_semantic_commits_v1(p_limit)`: one `UPDATE … SET observed_at = GREATEST(clock_timestamp(), trigger_at) WHERE … observed_at IS NULL`; first write wins; no clock lock; `service_role` only. Called post-commit (fire-and-forget) at the three commit sites and by a new in-process API worker on the `voice-retention.worker.ts` pattern (interval a PO setting).

---

## 5. Placement tiers (C1): what each placement needs, and the certified fallback

The presentation clock (`replayPresentationClock`) knows file positions only; the server knows the capture clock (`transient-presentation-map.ts:61-79`, `RunTimeline.fileMs`, `transient-mix-plan.ts:68-105`) **[PROVEN]**. The only link between a capture position and the DB clock is the call's origin bracket `calls.created_at < wall(capture 0) ≤ calls.started_at` (audit B §1 **[PROVEN]**); no persisted event carries a capture-clock position **together with** a wall stamp that *precedes* that position (`server_confirm_call_playout_v1`, `0190`, fixes `reply_clock_start_ms` without any wall stamp **[PROVEN]**). Therefore:

### 5.1 Tiers

| Tier | Placement kinds | Needs | Proof | Certified? |
|---|---|---|---|---|
| **0** | `ORDINAL_ONLY` (text-only / V1 versions, reading pace in SP order); `AFTER_LAST` (→ `afterEnd`) | nothing | no time claim is made | **yes** |
| **1** | `RUN_START(r)` (the run of call recording r, when `D ≤ created_at(r)`); `ITEM_START(j)` (a TEXT item whose admission instant ≥ D; a NOTE item whose `accepted_at` ≥ D, session-order claim only) | **A-3** (the DB clock did not step backwards between D and the compared instant); for `RUN_START` additionally nothing about drift (`wall(capture 0) > created_at` is the origin itself) | two instants on one DB clock, compared | **yes, conditionally** — under D-RB2-2 option (a) or (b) |
| **2** | `IN_RECORDING(r, clock_ms)` with `clock_ms = ceil((D − created_at(r))(1 + ρ))` | **A-2** (capture-clock drift ≤ ρ) **and** A-3 | the origin bracket plus a drift bound | **[NOT CERTIFIED]** — computed and typed, refused by every certified consumer until a measured drift bound exists |

**Certified fallback (C1).** Whenever the Tier a placement needs is not established, the placement **degrades to the next later provable kind in presentation order**: Tier 2 → the next `RUN_START` or `ITEM_START` after the recording, else `AFTER_LAST`; Tier 1 (if A-3 is not accepted) → `AFTER_LAST`. Degradation only ever moves a disclosure **later**. The server emits the computed Tier-2 placement **and** its certified degradation side by side (`placement`, `certifiedPlacement`); the certified consumer reads only the latter (§6).

### 5.2 Product consequence, stated plainly

With Tier 2 uncertified, a Replay of **one call** discloses **nothing during its audio**: every `RECORDED` disclosure of that call lands in `afterEnd` and is carried by the separately decided end-of-Replay policy (E-0 … E-2s). A Replay spanning several recordings or mixed text discloses at later run or item starts. In-call reveals (analysis appearing during QANDEEL's reply) return only when A-2 is replaced by evidence: a measured drift bound per device class, or the optional `call_clock_marks` (an S8B-05 command change, **not proposed**). This is the honest result of the invariant, not a limitation of the ledger.

### 5.3 A-3 options for Tier 1 (D-RB2-2)

| Option | Mechanism | Assumption left | Cost | Recommendation |
|---|---|---|---|---|
| **(a) declared + detected** | A-3 is declared. Detection: lock order makes `trigger_at` strictly increasing along every Session's ledger prefix **[PROVEN, audit I §2.2]**; the observer stamps `observed_at ≥ trigger_at`. The read checks both chains for the Session; any violation ⇒ the Session is `UNESTABLISHED` (fail-closed). A hosted clock monitor (H) adds a global check. **Limit:** a backward step that no stamped event straddles is undetectable | A-3, narrowed to undetected steps | none beyond the read's check | **recommended** |
| (b) clock-free Tier 1 | A new AFTER INSERT trigger on `voice_private.calls` records the begin transaction's `pg_current_xact_id()` (xid8, wrap-safe) into a side table; the observer records `pg_current_snapshot()`'s xmax. `begin_xid8(r) ≥ snapshot_xmax(obs X)` proves the begin transaction's first write came after X was visible, so `wall(capture 0) > D` with **no clock at all**. `ITEM_START` likewise through the admission transaction's xid8 (a trigger on `conversation_turns`) | none for `RUN_START` / `ITEM_START` | a trigger on an **S8B-05** table and on `conversation_turns` (controlled amendments), two side tables, verifier cases | named; not recommended now (touches S8B-05 schema) |
| (c) Tier 0 only | no DB-clock comparison anywhere | none | nothing | the strictest reading; product consequence: only `afterEnd` and ordinal placements |

---

## 6. Typed placement handling (C3)

### 6.1 Server (0202 read) — every moment carries exactly one state and, when RECORDED, two placements

```
state:       RECORDED | PENDING | UNESTABLISHED | BROKEN | ORDINAL_ONLY
placement:   IN_RECORDING{recordingId, clockMs} | RUN_START{recordingId} | ITEM_START{selectedOrdinal} | AFTER_LAST   (RECORDED only)
certifiedPlacement: RUN_START{…} | ITEM_START{…} | AFTER_LAST   (RECORDED only; the §5.1 degradation of `placement` under the accepted tiers)
```
`d_at` never leaves the server. API translation (`replay-media`): `RUN_START` → `{runIndex}`; `ITEM_START` → `{selectedOrdinal}`; `IN_RECORDING` → `{runIndex, fileMs}` via the new `RunTimeline.fileMsAtOrAfter` (HELD end, conservative); `AFTER_LAST` → itself.

### 6.2 Mobile binding — a discriminated union, no `null`

```ts
type ReplayMomentAvailability =
  | { kind: 'RECORDED'; atMs: number }     // RUN_START → clock.runStartMs(runIndex); ITEM_START → that TEXT/NOTE block's startMs;
                                           // IN_RECORDING → runStartMs + fileMs (ENGINEERING_PREVIEW only; refused in CERTIFIED)
  | { kind: 'AFTER_END' }                  // AFTER_LAST: never during the audio, whatever the scope
  | { kind: 'UNRECORDED' }                 // PENDING / UNESTABLISHED / BROKEN / ORDINAL_ONLY / decoder refusal
```
`ReplayCosmosMomentInput.availableAtMs: number | null` is replaced by `availability: ReplayMomentAvailability` (a declared re-anchor of the s7-03 regex pins; the guard line itself is unchanged). `buildReplayCosmosTimeline(…, { mode })`:

| `mode` | `RECORDED{atMs}` | `AFTER_END` | `UNRECORDED` |
|---|---|---|---|
| `CERTIFIED` | `available = atMs` | `available = +Infinity` → the step is listed in `afterEnd`, never drawn in the scope, `heldByGuardMs` not computed | **refusal** `{ ok: false, reason: 'UNRECORDED_AVAILABILITY_IN_CERTIFIED_MODE' }` — the caller shows the neutral stage (§7) |
| `ENGINEERING_PREVIEW` | as above | as above | the existing `UNESTABLISHED_PRESENTATION_GUARDS_ONLY` policy, labelled on the step, `availabilityEstablished = false` |

`AFTER_END` therefore has **no path** to the speech guards: it cannot become `null`, and `+Infinity ≥ endMs` holds for every scope (the existing `d.at >= endMs` test at `timeline.ts:134` routes it to `afterEnd`). The scope's `availabilityEstablished` is true only when every drawn ordinal is `RECORDED` and the mode is `CERTIFIED`.

### 6.3 Which consumers run in which mode

- The in-app Replay behind a gate that is **open** to a person, and any export: `CERTIFIED`.
- The developer preview with gates closed (today's only reachable path): `ENGINEERING_PREVIEW`, selected explicitly by the caller, never by default.

---

## 7. Fail-closed policy for non-recorded certified paths (C2)

| Option | Behaviour for any certified scope that is not `RECORDED` (PENDING, UNESTABLISHED, BROKEN, or `UNRECORDED` input) | Shows snapshot or opening knowledge? | Simplicity |
|---|---|---|---|
| U-A (v1.0) | held mode: the scope's opening knowledge drawn throughout | **yes** — withdrawn | — |
| **U-N (recommended)** | the **neutral, analysis-free stage**: `emptyReplayStage()` for the whole scope (the COSMOS background, no marks, no labels, no camera target), `PENDING` shown as "not ready yet" and retried; timed reveals none; `afterEnd` governed by the end-of-Replay policy applies **only** to `RECORDED` disclosures, so a non-recorded scope has no tail content either | no | one branch in `ReplayCosmosWorld`: `scene.stages` is empty and the timeline is the refusal's neutral timeline (windows only, no steps) |
| U-B | no map: the composite shows the S7-03 "said so, with no Map" state | no | one branch in `ReplayMomentComposite`; loses the stage's spatial continuity between certified and non-certified Replays |

**Rule on opening knowledge.** A RANGE's opening knowledge (`initialOrdinal`, `timeline.ts:133`) is drawn **only** when the ordinal it names is `RECORDED` with `atMs ≤ startMs` — i.e. proven available before the range starts. In `CERTIFIED` mode an `UNRECORDED` opening ordinal is a refusal (§6.2), never a drawn opening state. **No knowledge is drawn because it exists in a Replay snapshot**: the projection points (`replay_analytical_projection_points`) decide *what* K(TC) is, the ledger decides *when* it may appear, and without the latter nothing appears.

---

## 8. The availability GET: identity binding against stale or mismatched answers (R-3)

`GET /replay/:replayId/versions/:versionId/availability` (same owner authorization as the moment reads; `Cache-Control: no-store`). The answer carries, besides the per-moment rows of §6.1:

| Field | Bound to | Phone check |
|---|---|---|
| `replayId`, `versionId`, `revision` | `replay_versions` (`0102:634`) | must equal the version the player holds; a revise / reopen changes `revision` → refuse |
| `sourceWindowBindingDigest` | the V2 render contract's `source_window_binding_digest` (`0195:80`); `null` for V1 | must equal the version's render contract view |
| `mapDigest` | SHA-256 over the canonical presentation map the server would send for this version (runs: `durationMs`, spans; boundaries) — **the same pure derivation as the playback map** | the phone recomputes it over the map it decoded (`decodePresentationMap`, `presentation-map.ts:110`); mismatch → refuse |
| `ledgerWatermark` | `max(through)` of the ledger prefix used | monotone across retries of a `PENDING` version; a decrease → refuse |
| per row | `runIndex < runs.length`, `fileMs ≤ run.durationMs`, `selectedOrdinal` ∈ the version's moments, states and kinds from the closed enums only | any violation → the whole answer refused, binding = `UNRECORDED` for every moment |

The playback answer (`state, runs, boundaries, readableForMs, reason`) stays **byte-identical**; the binding is verified on the phone without a wire change to CP1-B.

---

## 9. In-app ≡ MP4: a future CP2-A export proof, not production-proven (R-2)

On `main` there is exactly one production caller of `buildReplayCosmosTimeline` (`ReplayCosmosWorld.tsx:138`) and **no export implementation**; the export consumer exists only in the uncommitted `E:\rl01` harness **[PROVEN]**. v1.1 therefore claims: (i) one decision function and one typed input today, by construction; (ii) a contract test pinning the single caller and the typed input; (iii) **"identical decisions in the app and the MP4" is an input contract for the CP2-A export when it is built, proven then** on the device, under CP2-A's own authorization. It is **not** claimed as a property of production.

---

## 10. Semantic-commit abort reviewed against live conversation durability (R-4)

- **What is already durable before the ledger can act.** For text and voice-note exchanges, the USER and ASSISTANT turns are persisted and COMPLETED before the semantic chain commits (`conversation.service.ts:219, 258`; audit B §2 **[PROVEN]**). For a live call, the turn and exchange rows are written by `server_commit_live_call_turn_v1` / the close core, which **do not touch the Session clock**; the halves are committed later by the worker (`0191:1527-1731`) **[PROVEN]**. A ledger abort can therefore lose **an exchange's analysis**, never the person's message, QANDEEL's reply or the call's audio.
- **Failure classes of the recorder** and their effect: (1) integrity RAISE in step 6 — only on a state that *should* abort (a non-monotone clock); (2) FK violation — the Session was erased concurrently, the exchange must fail anyway; (3) resource errors (disk, OOM) — the transaction would fail regardless; (4) **a defect in the recorder body** — the one new risk: it would abort every semantic commit. Mitigations: the body is seven statements with no branching on content; V17 pins every pre-existing body; A-01 … A-07 run under a Data-API-shaped `authenticated` session (D2) in CI before hosting; HOSTED-DEPLOY-01 hosts 0201 behind its own verification (P-12).
- **Why not swallow the error.** A handler would be a `CATCH_TRAP` finding under the 0150 hazard guard, and a silently unrecorded transaction would make the Session `UNESTABLISHED` without anyone knowing. Fail-closed at commit is the honest behaviour; **kept** (D-RB2-9).
- **Retry semantics unchanged.** An aborted attempt leaves no row; the API's existing PT409 / 40001 handling applies; a re-run writes exactly one row (A-04).

---

## 11. Proof matrix v1.1 (test-first; negative tests by in-place revert)

Legend: **L** local + API CI on real PostgreSQL (the `rb2-timing` independent visibility poller is the oracle; no mocked clock decides an availability assertion) · **D** device / emulator · **H** HOSTED-DEPLOY-01 only.

### 11.1 Ledger atomicity (new, C4)

| # | Proof | Where | Acceptance |
|---|---|---|---|
| A-01 | **Multi-UPDATE reality:** a test-only counting trigger on `session_semantic_clocks` (created and rolled back inside the test) during one `commit_finalized_exchange_with_full_semantic_chain_v1` | L | ≥ 2 UPDATE events (the SP move plus ≥ 1 reservation) and **exactly 1** ledger row |
| A-02 | **Firing order:** the same, recording each firing's `OLD` into a test table | L | the first processed firing has the pre-transaction `OLD`; demonstrated, not relied on |
| A-03 | **Concurrent Sessions and the same Session:** W1 holds the clock lock at pre-commit for 2 s while W2 waits; then two Sessions interleaved | L | `row_B.from = row_A.through`; one row each; `trigger_at(B) >` the last poll that could not see A |
| A-04 | **Rollback, 40001 abort + retry, PT409 stale token, PostgREST-style re-run** | L | exactly the committed rows; `verify-0150` GUARD and the PT409 census (23) unchanged |
| A-05 | **Savepoint rollback inside the coordinator** after a reservation | L | one row, `from` = pre-transaction, `through` = the surviving final state |
| A-06 | **No-op transaction** (a call half REPLAYED; a capture with `current_sp NULL`) | L | no row; no abort |
| A-07 | **Deploy boundary:** a Session with commits before the trigger existed, then one after | L | one row with `covers_from_sp1 = false`; the read answers `UNESTABLISHED` for every moment |
| A-08 | **Planted defects (each must fail):** `from` from `OLD` instead of `latest.through`; `ON CONFLICT DO NOTHING` instead of the step-4 check; step-6 RAISE removed | L | at least one of A-01 … A-07 turns red per plant |

### 11.2 Temporal authority (corrected)

| # | Proof | Where | Acceptance |
|---|---|---|---|
| P-01 | COMMIT vs rollback vs delayed observation on a real text exchange; an independent 1 ms poller | L | **`trigger_at ≥ max(in-transaction clock_timestamp())` and `trigger_at <` first-visible**; `observed_at ≥` the last poll that could not see the row; a rolled-back exchange writes nothing |
| P-02 | `SET CONSTRAINTS ALL IMMEDIATE`, sleep, COMMIT; and a slow later deferred trigger without it | L | `trigger_at` early ≥ 1 s; `observed_at` not early |
| P-03 | Observers out of order; concurrent observers; the sweeper after a post-commit stamp | L | `observed_at` immutable after first write (55000 on any other UPDATE); `D(TC)` is the running max |
| P-04 | Missing observation (crash after COMMIT) → `PENDING` → sweep → `RECORDED` | L | the stamped value ≥ COMMIT return of the original transaction |
| P-05 | Observation latency report (200 commits; post-commit path and sweeper path) | L | reported P50 / P95 / max; never asserted |

### 11.3 Placement and tiers (new and updated, C1)

| # | Proof | Where | Acceptance |
|---|---|---|---|
| T-01 | `RUN_START`: `D ≤ created_at(r)` on a seeded two-call Session | L | placement at run r's start; `atMs = runStartMs(r)`; never inside the earlier run |
| T-02 | `ITEM_START`: a TEXT item admitted after D; a NOTE item accepted after D | L | the block's start; the NOTE case labelled session-order only |
| T-03 | **Tier-2 degradation:** `D` inside recording r (`created_at(r) < D ≤ ended_at(r)`) | L | `placement = IN_RECORDING`, `certifiedPlacement` = the next `RUN_START` / `ITEM_START` after r, else `AFTER_LAST`; the certified timeline uses the latter and **no frame inside r** reveals |
| T-04 | **A-3 detection:** a planted non-monotone `trigger_at` chain (test-only direct insert as owner) | L | the Session answers `UNESTABLISHED`; nothing repaired |
| T-05 | Analysis after the last audio window (`D > ended_at` of the only call) | L | `AFTER_LAST`; `afterEnd` lists it; the last frame unchanged |
| T-06 | FULL / RANGE / pause / resume / seek with `RECORDED` bindings; overlapping windows kept | L | existing RB-1 suites extended; a RANGE opens on a `RECORDED` ordinal only |
| T-07 | HELD span: an instant strictly inside a shortened HELD | L | `fileMsAtOrAfter` → the span's end; a planted `fileMs` throws |

### 11.4 Negative cases (new, C3) — each must fail by in-place revert

| # | Plant | Must turn red |
|---|---|---|
| N-01 | `AFTER_LAST` for the last audio moment of a scope whose end equals the audio end: assert **no frame ≤ the last audio frame** draws it, in FULL and in a RANGE ending at the audio end | the step appears in `afterEnd` with no `steps` entry; `knowledgeOnFrame(lastFrame)` excludes it |
| N-02 | decoder converts `AFTER_LAST` to `UNRECORDED` (the v1.0 `null` hazard) in `CERTIFIED` mode | the builder refuses instead of revealing at the speech guard |
| N-03 | builder maps `AFTER_END` to `endMs − 1` (or `endMs`) instead of `+Infinity` | a RANGE ending one frame before the audio end draws it: the assertion catches the early frame |
| N-04 | `CERTIFIED` mode accepts `UNRECORDED` with the guards-only policy | refusal expected; a drawn step is the failure |
| N-05 | certified consumer reads `placement` instead of `certifiedPlacement` | T-03 reveals inside recording r |
| N-06 | disclosure at `trigger_at`; observer without the visibility condition; `D` without the running max | P-01 / P-02 / P-03 |
| N-07 | a second `buildReplayCosmosTimeline` caller, or a caller passing `availableAtMs` | the single-caller / typed-input contract test |
| N-08 | GET answer with a foreign `revision`, a wrong `mapDigest`, `fileMs > durationMs`, or a decreased `ledgerWatermark` | the binding is refused whole; every moment `UNRECORDED`; `CERTIFIED` shows the neutral stage |
| N-09 | opening knowledge of a RANGE drawn from an `UNRECORDED` ordinal | refusal expected |

### 11.5 Authorization, privacy, deletion, hosted, device (unchanged scope)

| # | Proof | Where |
|---|---|---|
| S-01 | table ungranted; observer `service_role` only, refused to `authenticated` / `anon`; the recorder runs under an `authenticated` Data-API-shaped text commit (D2); `d_at` absent from every wire; nothing on the live wire | L |
| S-02 | 0130 erasure cascades with zero residue; `verify-0164` E01 / A04 green on a 0201 database; a revised / reopened version re-derives identically | L |
| H-01 | A-1 census on the hosted topology; the A-3 clock monitor; sweeper interval and the age-of-oldest-unobserved alert; 0201 hosted before any voice gate opens | H |
| D-01 | emulator (`E:\rl01` `rb1` harness + synthetic ledger rows): reveal frames at `certifiedPlacement`; the harness export draws the same frames from the same binding (**CP2-A preview, not production**); one iOS simulator interaction per the standing policy; **no FC-0 / HONOR repetition** | D |

---

## 12. Project-map reconciliation and `ab132099` (R-5, R-6)

- **The register exists.** `origin/docs/post-replay-gap-map-2026-11-23` (4 commits on `341ee392`) adds `docs/e2e/QANDEEL_POST_REPLAY_EXECUTION_GAP_REGISTER_2026_11_23.md` and reconciles the three locators to it. Its **R1 — RB-2** row already states RB-2's obligation (trigger vs COMMIT vs observation; rollback, `SET CONSTRAINTS IMMEDIATE`, delayed commits, concurrency, observers, monotonic clock, missing history, fail-closed fallback; a conservative observation, never a fabricated commit instant). v1.0 §10 duplicated it; **v1.1 does not**.
- **RB-2's documentation changes at execution are amendments to that register, not a parallel register:** (i) the R1 row gains the slice state, the tier decision taken, the migration numbers once they exist, and the link to this contract and its SHA-256; (ii) the three locators carry only the one-line pointer they already carry for R1; (iii) the "next migration" line moves to `0202` / `0203` at the slice that lands each number; (iv) the backlog's `QAN-BL-VIS-02` gets its progress note as every slice has done. The S8B-07 record gains a "§15 RB-2" section as the primary canonical record (banner lifecycle in the same change).
- **The register predates the PR #404 merge** (it says "Draft PR #404 … NOT MERGED"). Updating that is the docs branch owner's reconciliation at its own merge, **not RB-2's**; RB-2 states the fact here so that nobody repairs it under RB-2's name.
- **`ab132099`** (26 lines, the QAN-BL-CI-04 evidence note) stays on `replay/replay-cosmos-01`, unpushed; RB-2 branches from `main`; no slice carries it.

---

## 13. What is proved and what remains an assumption

| Claim | Status |
|---|---|
| `observed_at ≥ T_vis` (the authority is never early) | **PROVEN** (MVCC snapshot semantics; demonstrated MEASURED-ONCE) |
| `max(in-transaction clock_timestamp()) ≤ trigger_at < T_vis` | **PROVEN** (CommitTransaction order; P-01 asserts it) |
| One ledger row per committed semantic transaction; contiguity; no row for an aborted attempt | **PROVEN by construction** (§4.2) once A-01 … A-08 pass; firing order demonstrated, not relied on |
| `D(TC)` monotone; late for earlier parts, never early | arithmetic over the above |
| `calls.created_at < wall(capture 0)` | **PROVEN** (code order, audit B §1) |
| Authorized map reads hit the primary (A-1) | **PROVEN on `main`**; environment assumption at hosting (census H-01) |
| `RUN_START` / `ITEM_START` never early | **conditional on A-3** (option (a): declared and detected for straddled steps; option (b): assumption-free) |
| `IN_RECORDING` never early | **NOT ESTABLISHED** (needs A-2, unrecorded) → **[NOT CERTIFIED]** |
| `AFTER_END` never drawn in its scope | **PROVEN by type** (§6.2) once N-01 … N-03 pass |
| A non-`RECORDED` certified scope shows no analysis | **PROVEN by refusal** (§6.2, §7) once N-04, N-09 pass |
| App ≡ MP4 availability decisions | **by construction today; CP2-A export proof in future; NOT production-proven** |
| Observation latency on hosted Supabase | **UNPROVEN**; reported (P-05), bounded by the sweeper interval |
| NOTE items: audio captured before D while admitted after it | **DECLARED RESIDUAL**, session-order claim only (D-RB2-6) |

---

## 14. Decisions D-RB2-1 … D-RB2-9, updated

| ID | Decision | v1.1 recommendation | Change from v1.0 |
|---|---|---|---|
| **D-RB2-1** | The disclosure authority is the visibility-verified observation; `trigger_at` is a lower bound only | yes | unchanged |
| **D-RB2-2** | Tier 1 basis: **(a)** A-3 declared and detected (fail-closed on any detected violation), **(b)** clock-free transaction-visibility marks (touches S8B-05 schema), or **(c)** Tier 0 only. **Tier 2 (`IN_RECORDING`) stays [NOT CERTIFIED]** until a measured drift bound exists; `call_clock_marks` not proposed | **(a)**; Tier 2 not certified; A-1 accepted with the H-01 census | **changed** (v1.0 accepted A-2 with ρ = 200 ppm and certified in-recording placement) |
| **D-RB2-3** | Non-`RECORDED` certified scopes: **U-N** neutral analysis-free stage (recommended) or **U-B** no map; **U-A withdrawn**; `UNESTABLISHED_PRESENTATION_GUARDS_ONLY` survives only as the explicitly selected `ENGINEERING_PREVIEW` mode | U-N | **changed** |
| **D-RB2-4** | `PENDING` is a refusal ("not ready yet", retried; copy row PROPOSED for the Copy Gate); sweeper interval (proposal 30 s) and batch limit | yes; 30 s | unchanged |
| **D-RB2-5** | `0201` = ledger + observation (hostable alone, before any voice gate opens); `0202` = the availability read; amends CA-RL-01 v1.1 row L and R2 §8; RB-3's names read later (or folded into 0202 by PO choice) | 0201 / 0202 | unchanged |
| **D-RB2-6** | `ITEM_START` basis for TEXT (admission instant) and NOTE (`accepted_at`, session-order claim with the declared residual), or the stricter "first TEXT item admitted ≥ D" | admission-based | unchanged |
| **D-RB2-7** | Controlled amendments: T-03A2 (trigger on the clock), T-03C (instants as Replay presentation authority only), CP1-B C-B2 / D-05.5 (disclosure at a later run / item start; **inside a later window only if Tier 2 is ever certified**), 0195 L-3 clarification / L-4 amendment; plus, under option (b) only, an S8B-05 schema amendment | approve as named; (b)'s amendment not requested | narrowed |
| **D-RB2-8** | Transport: a separate availability GET with the §8 identity binding (playback answer byte-identical) versus a new key on the CP1-B playback answer | separate GET with binding | binding added |
| **D-RB2-9** | Registry: unregistered (like the clock); excluded from Export My Data; a ledger failure aborts the semantic commit (§10 review) | unregistered; excluded; abort kept | review added |

Not re-opened: first-tap, the HONOR speaker criterion, the PR #404 iOS exception, end-of-Replay options (which now carry **every** single-call disclosure under Tier 0/1, so that decision becomes load-bearing for the product and is flagged, not pre-empted).

---

## 15. The smallest safe first execution slice (identified, not implemented)

**RB-2/S1 — migration `0201`: ledger + observation, database only.**

| Aspect | Content |
|---|---|
| Objects | §4.1 table (with `covers_from_sp1`), the §4.2 firing-order-independent recorder, the append-only guard, `server_observe_session_semantic_commits_v1`, `server_observe_unobserved_semantic_commits_v1`, posture, terminal self-check |
| Tests first | A-01 … A-08, P-01 … P-05, S-01, S-02, the audit I V01–V18 posture / erasure / GUARD / frozen-body cases; the static contract (`0201` follows `0200`, one transaction, exactly these objects, no substrate word in the file name, the s8b-05 `slice(-12)` re-anchor declared) |
| Wiring | `package.json` `verify:semantic-commit-instants:integration`; `api-ci.yml` step after `verify:reading-reliance:integration`; `database/README.md` section; locators "next migration 0202"; the register's R1 row amended (§12) |
| Not in S1 | no observer calls from the API (S2), no read, no wire, no mobile change, no export, no hosting; the Replay's behaviour is **unchanged** by S1 |
| Why it is the smallest safe slice | it is a pure recorder with no consumer: it can be wrong only by aborting a semantic commit (§10, mitigated by A-01 … A-08 under the Data-API role) and every day it is not hosted adds `UNESTABLISHED` history (P-12); it needs no tier decision, no copy and no pin re-anchor beyond the s8b-05 migration list |
| Exit | S1 CLOSED when its verifier is green in API CI, the static contract passes, the locators and the register row are updated in the same change, and the PR body declares the re-anchors; **merge only on «ادمج»** |

Subsequent slices (S2 observers, S3 read + GET, S4 mobile typed binding + U-N, S5 emulator / simulator proof) as v1.0 §6, each re-authorized separately.

---

## 16. STOP

Delivered for Product Owner review. No SQL, migration, code change, PR, CI run, device test, deployment or merge was made or is authorized by this document. Execution begins only on explicit PO authorization naming the accepted decisions of §14 and the slice of §15.
