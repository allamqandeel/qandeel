# RB-2 — Execution Contract v1.1.1: Limited Correction Addendum (PROPOSED, NOT AUTHORIZED)

**Date:** 2026-11-23
**Amends:** `RB2_EXECUTION_CONTRACT_v1.1.md` (sha256 `bf4665a7…`), which stays unchanged and remains the base text. This addendum replaces only the passages named in §5; everything else in v1.1 binds as written.
**Under:** the PO review "RB-2 v1.1 Review: Final Limited Corrections" (2026-11-23): v1.1 architecture accepted as the basis for the next step; execution **not** authorized.
**Baseline:** `main` `5ce3a70c`. Reading only: no SQL, migration, code, CI, device run, PR, merge or deployment. **None of the proposed tests (A-01 … A-10, P-01 … P-05, N-01 … N-09) has been written or executed.**
**Unchanged:** RB-1, FC-0 (300 ms), the COSMOS renderer, the PR #404 merge and its scoped iOS exception, the HONOR speaker criterion, the first-tap deferral, `ab132099` kept separate.

---

## 1. Deferred trigger timing (correction 1)

### 1.1 Two timings, kept apart

| Mode | When the recorder fires | What its `SELECT` of the clock sees |
|---|---|---|
| **Normal (`INITIALLY DEFERRED`)** | once per queued clock-UPDATE event, all at COMMIT, before the commit record and before visibility | the transaction's **final** clock state, in every firing |
| **`SET CONSTRAINTS ALL IMMEDIATE`** (or the trigger named IMMEDIATE) | the queued events fire at the end of the `SET CONSTRAINTS` statement; every later event fires at the end of its own statement (for a plpgsql body, at the end of the inner query) | the clock state **at that moment**, which later statements of the same transaction may still move |

No function on `main` issues `SET CONSTRAINTS ALL` (only named constraints at `0114:489, 631`) and no client can send SQL (every path is a PostgREST RPC) **[PROVEN]**. The IMMEDIATE mode is therefore reachable only through future code; the recorder must still be correct or fail closed under it.

### 1.2 What the v1.1 recorder would do under IMMEDIATE

Clock moves in one transaction: `(4,3) → (5,0)` (CU commit), then IMMEDIATE fires, then `(5,0) → (5,1) → (5,2)` (two reservations).
- First firing: `latest = (…, through (4,3))` from an earlier transaction; inserts row R1 `(4,3) → (5,0)`.
- Later firings: `latest = R1` (own write, visible), `final = (5,1)` then `(5,2)`; step 4 ("already recorded") is false, so they insert R2 `(5,0) → (5,1)` and R3 `(5,1) → (5,2)`.

Result: **three rows for one transaction.** Disclosure stays safe (all three become visible at the one COMMIT, so every `observed_at` ≥ that visibility, and D is a running max), but the ledger no longer means "one row per committed transaction", and a reader that treats a row boundary as a transaction boundary would be misled. v1.1's claim of one row per transaction holds **only in normal mode**. **Corrected below.**

### 1.3 Corrected recorder: one record per transaction, by identity [PROPOSED]

- **New column** `xact_id xid8 NOT NULL` = `pg_current_xact_id()` (top-level id; PostgreSQL ≥ 13; CI runs PostgreSQL 17 **[PROVEN]** `api-ci.yml:107`; same-transaction identity precedent `0130:275` `txid_current()`).
- **Per firing** (replaces v1.1 §4.2 steps 3–7):
  1. `final` := the clock row now; if `final.current_sp IS NULL` → return.
  2. `latest` := the Session's highest-`through` ledger row, `FOR UPDATE`.
  3. If `latest.xact_id = pg_current_xact_id()` (this transaction already recorded):
     - `latest.through = final` → return (normal mode: every later firing ends here);
     - `final > latest.through` → **fold**: `UPDATE latest SET through = final, trigger_at = GREATEST(trigger_at, clock_timestamp())` (IMMEDIATE mode);
     - otherwise → `RAISE … USING ERRCODE = '55000'` (abort; nothing is written).
  4. Else insert a new row: `from = latest.through` (or the coverage / deploy-boundary rule of v1.1 §4.2 step 5 when `latest` is absent), `through = final`, `xact_id`, `trigger_at = clock_timestamp()`; if not `from < through` → `RAISE 55000`.
- **Guard amendment.** UPDATE is admitted in exactly two shapes: (a) the observer: `observed_at` NULL → non-NULL, nothing else changed; (b) the fold: `OLD.xact_id = pg_current_xact_id()`, `observed_at` NULL before and after, only `through` (strictly increasing) and `trigger_at` (non-decreasing) changed. A row of another transaction cannot be folded, and a folded row cannot be observed before its transaction commits (it is invisible to every other snapshot).
- **Savepoints.** A fold or insert inside a rolled-back subtransaction is rolled back with the clock moves it recorded; the next firing re-derives from the surviving state. The record is either the transaction's surviving final state or nothing.
- **Outcome in both modes:** exactly one row per committed transaction with `through` = its final clock state, or an aborted transaction. Never a misleading partial history.

`xact_id` also becomes the join key for the clock-free evidence of §2.3 and §3, so 0201 needs no later change for them.

### 1.4 P-01 / P-02 corrected; new atomicity tests

| # | Mode | Assertion (proposed; **not executed**) |
|---|---|---|
| **P-01** | normal | one row; `through` = final state; `xact_id` = the transaction's id; **MVCC order**: a concurrent poll whose snapshot lacks the row precedes the observer's snapshot that contains it. **Numeric, reported under the test host's clock only:** `trigger_at ≥` every `clock_timestamp()` read by the transaction's statements before COMMIT; `trigger_at <` the first poll that sees the row |
| **P-02** | IMMEDIATE | `SET CONSTRAINTS ALL IMMEDIATE`, then the coordinator, then two further clock moves, a 2 s sleep, COMMIT: **one** row (folded), `through` = final; `trigger_at` ≥ the clock reads of the **last clock-moving statement** only, and may precede later statements and visibility by ≥ 1 s; the observation is unaffected |
| **A-09** | IMMEDIATE, savepoint | fold inside a subtransaction, ROLLBACK TO SAVEPOINT, one more clock move, COMMIT: one row, `through` = surviving final state |
| **A-10** | planted defects | (i) the fold replaced by an insert, (ii) the same-`xact_id` check removed, (iii) the guard admitting a fold by another `xact_id`: each turns A-01, P-02 or A-09 red |

---

## 2. Observation clock guarantees (correction 2)

### 2.1 Ordering is proven; numbers are not

| Statement | Kind | Status |
|---|---|---|
| The observer's snapshot contains X's row, so X was committed and visible **before** that snapshot was taken; the observer reads its clock **after** taking it | event ordering (MVCC) | **PROVEN** |
| `observed_at` (a number) ≥ the number the same clock showed when X became visible | numeric comparison of two clock reads | **only if the DB clock did not step backwards between the two events (A-3)** |
| `observed_at ≤ calls.created_at(r)` implies X was visible before call r began (Tier 1 `RUN_START`); `admission(j) ≥ D` implies X was visible before item j was admitted (`ITEM_START`) | numeric comparison of two events on one clock | **only under A-3** |

v1.1 §13 wrote "`observed_at ≥ T_vis` PROVEN". Corrected: the **ordering** is proven; the **numeric** inequality, and every Tier 1 placement built on it, is conditional on A-3.

### 2.2 Tier 1 is not unconditionally certified

v1.1's A-3 detection checks the monotone `trigger_at` / `observed_at` chain of a Session. It detects only a backward step that falls **between two consecutive ledger events of that Session**. A step between an observation and an unrelated `calls.created_at` or turn admission is **not detectable** by it. Tier 1 is therefore **"certified under declared A-3"**, never unconditionally.

### 2.3 The strictly safe fallback, with no clock assumption

| Placement | Clock-free? | Why |
|---|---|---|
| **Neutral stage** for every non-`RECORDED` scope (U-N) | yes | shows no analysis |
| **`AFTER_END`** for every `RECORDED` disclosure | yes | `RECORDED` rests on the existence of a committed, observed row (MVCC only); the disclosure is placed after all presented content, so no numeric comparison is made. What a tail shows remains the end-of-Replay decision (E-2s already requires `RECORDED`) |
| `RUN_START` / `ITEM_START` | **no** (A-3) | numeric comparison, §2.1 |
| `IN_RECORDING` (estimate) | **no** (A-2 and A-3) | stays NOT CERTIFIED |
| `ORDINAL_ONLY` (text-only, the merged S7-04 pacing) | no clock, but **not a historical-availability claim** | post-response analysis anchored at SP k can become available after item k+1 was admitted; it is kept unchanged as the existing behaviour, and whether a certified text-only Replay uses it or `AFTER_END` is a later PO decision (D-RB2-12, not needed for S1) |

**A clock-free Tier 1 needs no assumption and no clock**, if each comparison event records its snapshot: `pg_visible_in_snapshot(X.xact_id, E.snapshot)` with the ledger row present proves X committed and visible before event E. For `RUN_START`, E = the call-begin transaction (a snapshot column or side row written at `voice_private.calls` insert: an **S8B-05 schema** amendment); for `ITEM_START`, E = the turn-admission transaction (a `conversation_turns` insert: a core-table amendment). Named, not proposed for RB-2 (S8B-05 stays closed); 0201's `xact_id` makes it possible later without changing 0201.

### 2.4 P-04 corrected

v1.1 P-04 required the sweeper's stamp to be numerically ≥ the client's receipt of the COMMIT response. That compares two clocks and is not a property of the design. **Replaced by:**

| # | Assertion (proposed; **not executed**) |
|---|---|
| **P-04** | (i) an observer started while X is still in progress stamps **zero** rows; (ii) after a simulated crash between COMMIT and the post-commit call, the read answers `PENDING`; (iii) the sweeper stamps X, and inside the sweeper's transaction `pg_visible_in_snapshot(X.xact_id, pg_current_snapshot())` is true; (iv) a second observer or sweep changes nothing. **No comparison with the client's receipt time.** |

---

## 3. The evolving Replay map: in-call reveals (correction 3)

### 3.1 Why v1.1 cannot reveal during a single call

To reveal K(k) at capture position c of recording r, a certified consumer needs proof that **every sample at or after c was captured after X became visible**. The only link today is the call's origin, `calls.created_at < wall(capture 0)` **[PROVEN]**; reaching c from it needs a drift bound (A-2) plus A-3. Nothing in the live protocol supplies a better link **[PROVEN]**, `apps/api/src/voice/call/live-call.protocol.ts:109-143`:
- `AUDIO`, `MUTE`, `UNMUTE` and `BARGE_IN` carry `captureMs` stamped **before** the server receives them. They bound capture time from above, which is the wrong direction.
- `PLAYOUT` carries `playedMs`. The `reply_clock_start_ms` derived from it is a server estimate (floor to 20 ms, output latency unmeasured, `0190:640-643`), not a proof.
- `STATE`, `HEARTBEAT` and `ACK` carry no capture position from a server-initiated exchange.

So the v1.1 fallback places every single-call disclosure after the audio. **This is an interim safety result, not product acceptance.**

### 3.2 The minimum additional evidence

What is missing is one fact per call, refreshed regularly: **an event E known to the database, and a capture position `c_E` captured after E.** Combined with X visible before E, this proves that every capture position ≥ `c_E` was captured after X became visible. It needs only the capture clock's monotonicity, which the protocol already requires (`live-call.protocol.ts:32-38`: it keeps running while muted or reconnecting and rises by 20 per packet).

### 3.3 Options compared

| Option | Evidence added | Assumptions left | In-call reveals | S8B-05 change | Reveal latency |
|---|---|---|---|---|---|
| **M-0** the v1.1 after-audio fallback | none | Tier 0: none. Tier 1: A-3 | none for a single call; at later run or item starts otherwise | none | after the audio |
| **M-1** a measured drift bound | device measurements of the capture-clock rate against a reference, per device class (no code) | A-2 on measured classes only, plus A-3; unmeasured devices stay uncertified | yes, on measured classes | none | observation + drift margin (0.72 s per hour at 200 ppm) |
| **M-2** a snapshot-stamped capture echo **(recommended minimum)** | every T seconds while ACTIVE (proposal T = 2 s), the call's server inserts a mark row with `pg_current_snapshot()` and then sends `CLOCK_MARK{markId}`. The phone answers `MARK_ECHO{markId, captureMs}`, with `captureMs` rounded **up** to the next 20 ms boundary at receipt, and the server stores it | **none on clocks or drift.** A-1 (primary reads) stays; that the phone engine can read its capture position at receipt is **NOT VERIFIED** | yes, every call | **yes**: two additive messages (protocol v1 amendment), one table, one command | observation latency + up to T + one round trip |
| M-3 as M-2, with a numeric `sent_at` instead of a snapshot | same messages | A-3 | yes | yes | same |

**How M-2 plugs into RB-2 without reopening it.**
- The 0202 read gains one rule: the certified placement inside recording r is the smallest echoed `captureMs` of a mark of r whose snapshot sees the `xact_id` of the moment's last contributing ledger row.
- That position goes through `RunTimeline.fileMsAtOrAfter` to `{runIndex, fileMs}`.
- If S3 shapes the certified placement as `{basis, runIndex, fileMs} | {basis, itemOrdinal} | AFTER_END`, M-2 only adds a `basis` value. The mobile timeline, the U-N stage and every guard stay unchanged.
- The speech guard and FC-0 still apply on top: a mark never lets a disclosure run ahead of audible speech.

**Dependency proposal (for PO review; not started, not owned by RB-2):**
- A separate S8B-05 controlled amendment, with its name and owner set by the PO, delivers M-2: protocol messages, the native echo, the marks table, its retention and cascade, and a verifier.
- It depends only on RB-2/S1, for `xact_id`.
- RB-2/S3 and S4 can ship first on M-0. Single-call in-call reveals are then enabled by M-2 without a mobile wire or timeline change.
- RB-2 is **not** closed as product-complete for single-call Replay until the PO either accepts M-0 explicitly or M-2 (or M-1) lands.

---

## 4. Execution scope (correction 4)

### 4.1 Decisions split by slice

| Needed for | Decision | Recommendation |
|---|---|---|
| **S1 (0201)** | **D-RB2-1** the authority is the visibility-verified observation; `trigger_at` is a lower bound only | yes |
| S1 | **D-RB2-5a** number `0201` = ledger + observation, hostable alone before any voice gate opens | yes |
| S1 | **D-RB2-7a** controlled amendment T-03A2: a trigger on the clock; the clock keeps no timestamp column | yes |
| S1 | **D-RB2-9** unregistered, excluded from Export My Data, a recorder failure aborts the semantic commit (v1.1 §10) | yes |
| S1 | **D-RB2-11 (new)** the recorder keeps one record per transaction by `xact_id` and **folds** under IMMEDIATE timing (§1.3); the alternative is to **abort** any transaction whose recorder fires before a later clock move | fold (both keep one correct record or fail closed; fold avoids a commit failure if future code ever uses IMMEDIATE, and the V14 census still forbids `SET CONSTRAINTS ALL`) |
| S2 (observers) | **D-RB2-4** `PENDING` refuses; sweeper interval and batch limit | yes; 30 s |
| S3 / S4 | **D-RB2-2** the tier basis: Tier 0 strict, Tier 1 under declared A-3 (§2.2), Tier 2 not certified | Tier 1 under declared A-3, labelled as such; Tier 0 wherever A-3 is not accepted |
| S3 / S4 | **D-RB2-3** U-N neutral stage | U-N |
| S3 / S4 | **D-RB2-5b** `0202` = the availability read | yes |
| S3 / S4 | **D-RB2-6** the `ITEM_START` basis | admission-based, under A-3 |
| S3 / S4 | **D-RB2-7b** T-03C, CP1-B C-B2 / D-05.5 and the 0195 L-3 / L-4 amendments | approve as named |
| S3 / S4 | **D-RB2-8** a separate availability GET with the identity binding | yes |
| S3 / S4 | **D-RB2-12 (new)** certified text-only Replay: keep the S7-04 `ORDINAL_ONLY` pacing labelled as ordinal, or use `AFTER_END` | keep `ORDINAL_ONLY`, labelled; not a historical-availability claim |
| Later, outside RB-2 | **D-RB2-10 (new)** the in-call timing evidence: M-2, M-1, or M-0 accepted explicitly | **M-2** as a separate S8B-05 controlled amendment after S1 |

### 4.2 Updated S1 readiness verdict

**S1 (migration 0201: ledger, `xact_id`, fold-capable recorder, append-only guard, observer and sweeper functions) is READY FOR PO AUTHORIZATION, not authorized.**
- **Conditions:** D-RB2-1, D-RB2-5a, D-RB2-7a, D-RB2-9 and D-RB2-11.
- **Its tests are proposed, not executed:** A-01 … A-10, P-01 … P-05 as corrected here, S-01, S-02, and the audit I V01–V18 posture, erasure, GUARD and frozen-body cases.
- **S1 changes no Replay behaviour.** It needs no tier, copy, wire or mobile decision, so none of the S3/S4 decisions or D-RB2-10 blocks it.
- **Technical prerequisite:** hosted PostgreSQL ≥ 13 for `xid8`. CI runs 17. The hosted version is checked at HOSTED-DEPLOY-01.

---

## 5. Passages of v1.1 replaced by this addendum

| v1.1 passage | Replaced by |
|---|---|
| §4.1 table columns (add `xact_id`); §4.2 steps 3–7; guard UPDATE shapes | §1.3 |
| §11.1 A-08 (extended by A-10); §11.2 P-01, P-02, P-04 | §1.4, §2.4 |
| §5.1 Tier 1 "yes, conditionally"; §5.3 option (a) "recommended" wording; §13 rows "`observed_at ≥ T_vis` PROVEN" and "`RUN_START` / `ITEM_START` never early" | §2.1, §2.2: ordering proven, numbers under declared A-3 |
| §5.1 Tier 0 row (`ORDINAL_ONLY` "no assumption") | §2.3: no clock, but not an availability claim (D-RB2-12) |
| §5.2 "the honest result of the invariant" | §3: interim safety result, not product acceptance; D-RB2-10 |
| §14 decision table, §15 slice conditions | §4 |

---

## 6. The outstanding in-call timing decision

**D-RB2-10.** How do analytical reveals return during a single call without weakening the invariant?
- **M-2 (recommended):** a snapshot-stamped capture echo, delivered as a separate S8B-05 controlled amendment after RB-2/S1. It needs no clock or drift assumption.
- **M-1:** a measured drift bound per device class. It needs no code but carries declared assumptions.
- **M-0:** accept after-audio reveals for single-call Replays explicitly as the product behaviour.

Until the PO decides, M-0 is the safe interim and RB-2 is not product-complete for single-call Replay.

---

## 7. STOP

Delivered for PO review. No SQL, migration, implementation, CI run, device run, PR, merge or deployment.
