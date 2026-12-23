# ANDEEL — INTEL-SEMANTIC-REVIEW-01 — Stage 3 Authorization Decisions, CA-15 and the Stage 2 G3-E Closure (v1)

**Status:** governing decision record. It records what the Product Owner decided on 2026-12-20 in "ANDEEL —
INTEL-SEMANTIC-REVIEW-01 — Stage 3 — Knowledge Stewardship — Product Owner Approval & Execution Authorization". It
decides nothing new.

**Binds over** the Phase C implementation contract v1
([`QANDEEL_INTEL_SEMANTIC_REVIEW_01_PHASE_C_IMPLEMENTATION_CONTRACT_v1.md`](QANDEEL_INTEL_SEMANTIC_REVIEW_01_PHASE_C_IMPLEMENTATION_CONTRACT_v1.md),
byte-pinned in `SHA256SUMS` and not edited) wherever the two differ. The changed places are listed in §2.3.

**Proposal it approves:** `ANDEEL_INTEL_SEMANTIC_REVIEW_01_ROADMAP_AND_STAGE3_PROPOSAL_v1.md` (outside the repository, in
`E:\QANDEEL_REPORTS\INTEL-SEMANTIC-REVIEW-01\`), whose content this record carries in full where it binds.

## 1. Decisions

| # | Decision |
|---|---|
| D-S3-1 | **CA-15 adopted** (§2): the integrated acceptance model and the revised dependencies |
| D-S3-2 | **Stage 2 CLOSED (CONDITIONAL) at G3-E** (§3) |
| D-S3-3 | **Stage 3 scope:** WP3.0 – WP3.5, including the live-call evaluation harness |
| D-S3-4 | **Duplicates are measured twice:** created-topic duplicates (the original A1-T3, threshold ≤ 5 %, unchanged) and current-projection duplicates after stewardship. Transient duplicate visibility and correction latency are reported beside them |
| D-S3-5 | **Every new correction and stewardship capability stays inactive on hosted environments** until separately authorized. STEWARDSHIP stays `LEGACY` for every hosted person, so every new writer answers `NOT_ACTIVE` there. No hosted route or mobile surface is turned on |
| D-S3-6 | **Copy Gate:** the complete Arabic and English wording is prepared for the Product Owner's review. Final user-facing wording needs his separate approval; until then the strings are marked provisional and are not shipped active |
| D-S3-7 | **W's real repair is deferred to the FIE.** Dry runs on isolated byte copies are authorized |
| D-S3-8 | **Tranche:** USD 10.35 for Stage 3 and G4-E. The hard cap is USD 35.50; USD 1.00 stays reserved for the deferred E2; the unallocated margin is USD 0.4865 |
| D-S3-9 | **The D-9 effort comparison** moves to the dedicated AI COST & COMPUTE EFFICIENCY AUDIT. It is excluded from this tranche |

### 1.1 The binding intelligence requirements (amendments A – D)

- **A. Prevent duplicates, not merely repair them.**
  - ANDEEL must improve both: avoiding unnecessary duplication when a topic is created, and repairing it afterwards.
  - Created and current duplicates are measured separately (D-S3-4). Post-processing never conceals a creation-quality failure.
  - Any interpretation change is measured on development cases and must preserve discovery, attribution and meaningful topic separation.
- **B. Natural conversational correction.**
  - The person corrects ANDEEL naturally in written conversation, voice messages and live calls. Correction does not depend only on fixed commands, special wording or opening the World.
  - ANDEEL tells an intended correction apart from ordinary disagreement or uncertainty, and applies it only through the governed correction authority.
  - An ambiguous or materially consequential correction is clarified or confirmed first.
  - The person's authoritative correction outranks autonomous stewardship.
- **C. Stable evolving understanding.**
  - A reversal needs meaningful new evidence or an authoritative correction by the person.
  - Topics that are distinct but related stay distinct. Semantic similarity alone never merges.
  - Meaningful parent / subtopic relations (RELATION) are preserved.
  - Overturn rates and stability evidence are reported. Knowledge integrity is never traded for topic-count metrics.
- **D. Preserve knowledge and history.** Use the existing revision ledger and the authoritative establishment paths. Preserve:
  - evidence and provenance;
  - historical Replay and export semantics, subject to the canonical privacy and erasure obligations;
  - valid, independently supported Memories and Readings;
  - cross-topic relations;
  - the person's corrections and their authority;
  - reversibility and exact reinstatement;
  - consent, security, account isolation and erasure.

  No correction silently destroys valid knowledge.

### 1.2 Execution boundaries

**Authorized:**
- WP3.0 – WP3.5 within the scope and budget above;
- Stage 3 engineering acceptance;
- G4-E, under its documented prerequisites.

**Not authorized without separate approval:**
- push or merge;
- hosted deployment or database migration;
- hosted activation;
- any change to the Product Owner's real knowledge world;
- opening a holdout set before the development readiness gate;
- additional spend, including AH-B;
- Stage 4;
- unrelated architectural or visual redesign.

Every paid run has a passing free preflight, a bounded limit and a stated objective. Work stops before any cap is exceeded.

## 2. CA-15 — Integrated acceptance (adopted)

### 2.1 Two kinds of acceptance, kept apart

| | Engineering acceptance | Personal product acceptance |
|---|---|---|
| Who judges | The Product Owner, on evidence | The Product Owner, in his own natural use |
| When | At the end of every stage (S-n) and every arc (G3-E … G6-E) | Once, in the FINAL INTEGRATED REAL EXPERIENCE (FIE), after Stage 7 |
| Evidence | Automated functional and semantic evaluation (development set at stage gates; holdout at arc gates); integration and regression; privacy, consent and erasure drills; Replay integrity; longitudinal continuity and cross-stage compatibility; quality, reliability, latency and cost | The E2 shadow on his account; the switch to `ACTIVE`; A1-NH, A2-NH, A3-NH; A2-C5 (voice and dialect, physical devices); A3-I8 (real delivery, physical devices); W's repair applied to his real world |
| Recorded as | PASS / FAIL / NOT MEASURED per threshold | **`DEFERRED TO FIE — NOT PASSED`** until his verdict; never PASS before it (`QAN-BL-INTEL-32`) |

### 2.2 Gates

| Gate | Replaces | Evidence |
|---|---|---|
| S-n | — | Targeted tests; the stage's migration verifiers; development-set harness scores with the rubric judge; regression against B-0 (Phase C §10.6); the stage's drills; one integration CI cycle; iOS simulator / Android per §12 |
| G3-E | G3 | Development set at the integrated head; integration CI; the activation-blocker register |
| G4-E | G4 | AH-A + LH once against §10.4's ARC 1 rows (AH-B only on a separately approved second attempt); CB-1 … CB-8, CB-10; A1-X1; W dry runs; H replayed; A1-H1 over every existing Replay |
| G5-E | G5 | ARC 2 rows on holdout; CB-1, 5, 6, 8, 9, 10; H replayed; automated voice and dialect regression |
| G6-E | G6 | ARC 3 rows; delivery proven on simulator / emulator with the approved neutral copy; CB-1, 4, 5, 9 |
| FIE | NH at G4 / G5 / G6; E2; the G3 switch; device sessions | §2.4 |

### 2.3 Dependencies; the Phase C places this changes

| Stage | Depends on |
|---|---|
| 3 | G3-E; Stage 2 `ACTIVE` **in evaluation databases only**; every hosted person `LEGACY` |
| 4 | G4-E; T-2 approved |
| 5 | 4; CA-08 / CA-10 copy approved |
| 6 | 4, 5; NOTIF-02 exit gate addressed in the stage; T-3 approved |
| 7 | 6; growth contract approved |
| FIE | G6-E; §2.4's entry criteria |

Changed Phase C places: §5.2 (dependency table); §6.3 G3 / G4; §7.3 G5; §8.3 G6; §10.1 principle 5; §10.3 item 5 (NH
"mandatory for every arc" now means mandatory in the FIE for every arc); §10.7 item 4; §12's physical-device row (physical
devices at the FIE). The change is lawful under §10.1: no holdout of any arc has been opened.

**Unchanged:**
- every threshold of §10.4 and every critical blocker of §10.5;
- §10.6's regression tolerance;
- the holdout sets and their independence rules;
- §11.5's spend controls;
- §12's CI rules.

### 2.4 The FINAL INTEGRATED REAL EXPERIENCE

**Entry criteria:**
- G6-E passed;
- every activation blocker closed or accepted in writing (`QAN-BL-INTEL-26`, `QAN-BL-INTEL-29`, any later one);
- `QAN-BL-MATCH-07` and `QAN-BL-CI-14` closed;
- the hosted database caught up and the integrated build deployed (`QAN-BL-PROD-15`);
- his consent granted in the product;
- the FIE budget approved.

**Order:**
1. `SHADOW` for every responsibility on his account, through text, voice message, call, a return to an earlier matter and a no-topic conversation.
2. The shadow summary and his decision to switch.
3. `ACTIVE`, and W's repair on his order.
4. Natural use across every modality, the World and Replay.
5. Verdicts A1-NH, A2-NH, A3-NH, A2-C5 and A3-I8, each PASS or FAIL.
6. Correction on development cases for any FAIL, then a second pass on the affected verdicts.

### 2.5 The stated cost of the change

NH was the only check not limited by "author and implementer are the same AI system". With it deferred, a
misunderstanding could stay hidden across stages 3 – 7. Mitigations:
- H is replayed at every arc gate;
- AH-B stays sealed;
- a FIE corrective reserve is kept;
- the Product Owner may look at any stage voluntarily without it becoming a gate.

## 3. Stage 2 — CLOSED (CONDITIONAL) at G3-E

**Evidence.** Development set, real providers, Stage 2 `ACTIVE` in disposable databases only:
- E1: 30 AD and 6 LD cases, 391 of 391 turns completed.
- C-20: two long calls, 127 of 127 turns.
- B-5: a consolidation-established topic bound later in its own conversation, every batch `COMPLETE`.
- `QAN-BL-INTEL-31` corrected and integrated.
- The integration CI ran with the recorded exceptions (`QAN-BL-MATCH-07`, `QAN-BL-CI-14`, the iOS dispositions of the identity record §9A).
- Spend: USD 23.6635.

**Met on development:**
- A1-T1 discovery: 97.1 / 95.0 / 91.7 %.
- A1-T2 false topics: 0 / 3.7 / 0 %.
- A1-T4: 0 of 8.
- A1-T6 returns: 100 / 91.7 %.
- A1-A1 attribution: 96.1 / 86.6 / 89.5 %.
- A1-K1: 94.5 / 96.1 %.
- A1-K2: 90.0 %.
- A1-G3 and A1-O1: 0 and 0.

**Carried unchanged (never closed by this closure):**

| Item | Carried to |
|---|---|
| A1-T3 created-topic duplicates 17.5 / 25.9 / 29.4 % (threshold ≤ 5 %) | Stage 3 (prevention and repair) and G4-E |
| A1-N1 names 82.5 / 66.7 % (≥ 85 %) | Stage 3 and G4-E |
| Strand division; re-attribution to no topic (`QAN-BL-INTEL-29` point 5) | Stage 3 |
| A1-K3 on long calls (p95 5.71 s) | G4-E, with its cause analysed before |
| A1-L1 … L4 (not measured) | G4-E through WP3.5 |
| `QAN-BL-INTEL-29` (other points) and `QAN-BL-INTEL-26` | Activation blockers before the FIE |
| E2 shadow; the `ACTIVE` switch; A1-NH | `DEFERRED TO FIE — NOT PASSED` (`QAN-BL-INTEL-32`) |

**Hosted:** nothing activated; every person `LEGACY`; the hosted database behind (`QAN-BL-PROD-15`).

## 4. PO decisions F-1, F-2, F-3 (2026-12-20, "Controlled Continuation Directive")

The Product Owner approved three findings of the evaluation that followed the integration checkpoint. They are corrected
under the existing Stage 3 authorization, with no new budget. The directive is the authority; this is its summary.

| Finding | Decision | Binding terms |
|---|---|---|
| **F-1** Consent epoch and historical evidence | Correct now | Keep current-epoch fencing for new and in-flight operations. Validate current analysis permission and the historical eligibility of evidence. Exclude suppressed, erased, withdrawn or otherwise unauthorized evidence. Never resurrect forgotten knowledge (merge, split, reinstatement, retrieval, derived knowledge). Preserve atomicity, ownership, provenance and lock order. Lineage never bypasses consent. Positive and negative controls for GRANT, PAUSE, RESUME, WITHDRAW, SUPPRESS and concurrent changes. Never weaken the fence globally. |
| **F-2** Semantic duplicate discovery | Topic-level embeddings (`text-embedding-3-small`, existing infrastructure and permissions) | Vectors of grounded topic names and descriptions, read by the stewardship world read and updated when that content changes, never per turn. Reuse caching, dedupe and cost controls. Missing, stale, suppressed and erased vectors are handled safely; no unauthorized dispatch. Shared or adjacent evidence is **not** an unconditional requirement: similarity, evidence, longitudinal continuity, identity and context, distinct-topic relations and meaningful differences are combined. Similarity nominates, never merges. Calibration on development data only; the holdouts stay closed. Report candidate recall, volume, merge precision, false merges, residual duplicates, latency and incremental cost. A1-T3c ≤ 5 % stays binding; prevention at creation and repair afterwards are measured separately, and repair never conceals creation behaviour. |
| **F-3** False-topic discovery and repair | Independent finding, corrected within Stage 3 | Grounded false-topic candidate discovery inside the existing stewardship architecture. It distinguishes incorrectly established topics, sparse legitimate topics, dormant topics, mixed topics and related-but-distinct topics. Sparseness, inactivity or similarity alone never authorize retirement. Preserve independently supported knowledge, person precedence, Replay integrity, reinstatement, lineage and projection consistency. A1-C2 wrongful removals = 0. No parallel architecture; no W answers in production logic. |

**Sequence (binding).**
1. Targeted correction.
2. Free deterministic verification and negative controls.
3. Development-only calibration.
4. Integration verification.
5. Targeted paid evaluation of affected behaviour.
6. Comprehensive W repair dry runs on isolated copies, only once all three findings are corrected. A narrow split-only W
   evaluation may come earlier.
7. Readiness assessment.
8. G4-E, only after every readiness condition.

**Evidence already running.**
- The 79-case paid development replay `s3d-dev1` (head 293ab561, command cfa57d8f9c53, cap USD 3.50) and lane E
  continued unchanged. Their evidence is **pre-correction**: the baseline, and the evidence for unaffected behaviour.
- The guard refused the replies of three cases on lane caps (ad-059, ad-072, nc-synthetic-01). Those cases were re-run
  under their own free preflight (`s3d-dev1r`, command e348a0806c30, same head). Settled: 2.604530 + 0.044381 USD.
- Corrected-candidate evidence is recorded separately, with its own head.

**Budget.** Unchanged: hard cap USD 35.50; tranche 10.35; E2 reserve 1.00; the replay cap 3.50. Topic-embedding cost is
booked in the evaluation ledger as its own role. If the allocation becomes insufficient: stop, then ask.

## 5. Corrected-candidate evaluation and readiness (2026-12-21)

This section records the evidence the directive's sequence (steps 5–7) produced for the corrected candidate. It decides
nothing; it states which readiness conditions are met. Every figure is content-free (counts, codes, rates, USD). Each
run had its own free preflight. Repository: integration branch `intel/isr-01-arc1-stage3`, head bd0c1a07 (amendment 9),
not pushed.

### 5.1 Targeted paid evaluation of the corrected candidate (s3t-cand1)

- Head bd0c1a07, template isr_s3i_tpl2 (0001–0286), free preflight 16/16 (command 41e97fcbc18c). Profile integrated, Stage 2
  ACTIVE, STEWARDSHIP ACTIVE, episode close by 60 s silence. 53 development cases: the 22 with a created duplicate in the
  baseline (ad-013 / ad-065 are lane E's), 22 alternating cases of the 43 without, and the 9 no-topic cases.
- 53 / 53 ran; capHits 0; INCOMPLETE 0. Settled USD 1.313911 (baseline on the same cases 1.228680, +6.9 %).
- Paired against the pre-correction baseline s3d-dev1 (head 293ab561), the same 53 cases:

| Measure | Baseline | Candidate | Threshold |
|---|---|---|---|
| A1-T3c created duplicates | 29.9 % (32 / 107) | 13.4 % (11 / 82) | ≤ 5 % — NOT MET |
| A1-T1 discovery | 94.8 % | 89.6 % | no regression — REGRESSED |
| A1-T2 false topics | 1.9 % | 2.4 % | |
| A1-T4 no-topic cases violated | 0 of 9 | 1 of 9 | 0 — REGRESSED |
| A1-T5 absorbed topics | 0 | 1 | |
| A1-T6 returns | 93.8 % | 100 % | |
| A1-A1 attribution | 94.3 % | 90.4 % | no regression — REGRESSED |
| A1-K3 p50 / p95 | 1952 / 3078 ms | 1720 / 2739 ms | |
| A1-S2 distinct preserved | 100 % (9) | 100 % (8) | |
| A1-NC1 / NC2 | 100 % / 0 | 100 % / 0 | |

- Guard counters (all 494 interpretation items): 343 items saw at least one marked topic (508 marks, 425 in the same
  conversation); 289 units went to a marked topic; 31 topics were established beside a marked one, with a grounded
  difference the validator accepted; 3 SUBJECT_DIFFERENCE_NOT_SHOWN refusals.
- Where the residual is: 11 duplicates in 7 cases, 5 of them in one case (ad-015: six facets of one matter, each
  established beside the marked original with a grounded `differsFrom`). Without ad-015, 6 / 76 = 7.9 %.
- Where the regression is: four reference topics lost (ad-011, ad-058, ld-01, ld-06), their units placed on a marked
  nearby topic; one absorption (ld-06); one no-topic case (ad-069) acquired a topic. The guard's predicted cost to A1-T1
  materialised.
- Stewardship took no act in the replay (as in the baseline): repair is measured on byte copies (E1/F-2 pass), not here,
  so A1-T3p equals A1-T3c in this table.

### 5.2 Lane E — live-call composition on the real Model Router bindings (s3e2-call-ad013 / s3e2-call-ad065)

- Head bd0c1a07, template isr_s3i_tpl2; call-live preflights 13 / 13 each (commands eba04ba59a21 / 2570571922dc);
  lane cap 1.20, call ceiling 1.00; paid one after the other with no other paid lane running.
- Both calls complete and clean-stamped (`head` bd0c1a07, `clean: true`, failedTurns 0): ad-013 59 / 59 turns, USD 0.510596;
  ad-065 68 / 68 turns, USD 0.597461 (guard-settled 0.581409; the larger is booked). This is the clean targeted
  verification of the earlier unclean stamp and the incomplete ad-065. Clones dropped.

| Measure | ad-013 | ad-065 | Threshold |
|---|---|---|---|
| A1-L1 live ↔ durable agreement where they differ | 52.8 % (53 disputed) | 70.1 % (87 disputed) | ≥ 85 % — NOT MET |
| A1-L2 right late corrections applied in the call | 0 % (0 / 31) | 19 % (8 / 42; none after the call either) | ≥ 90 % — NOT MET |
| A1-L3 in-call display p50 / p95 | 19.7 s / 38.8 s | 1.4 s / 20.7 s | ≤ 5 s / ≤ 15 s — NOT MET |
| A1-L4 stale overwrite | invariant (verify-0275) | | 0 — MET |
| A1-K2 long-call liveness | 100 % | 100 % | ≥ 90 % — MET |

- Reconciliation items: ad-013 54 (DURABLE_STANDS 43, BOTH_REFINED 4, LIVE_ADOPTED 1, UNRESOLVED 5, STILL_OPEN 1);
  ad-065 68 (DURABLE_STANDS 58, BOTH_REFINED 6, UNRESOLVED 4). Topics created 4 / 8, each mapped to a reference topic
  (the Stage 2 C20 calls created 17 for 12).
- A1-L1 … L3 are measured here for the first time (Stage 2 recorded them "not measured"); no Stage 3 change targeted them.

### 5.3 W repair dry run on a byte copy (s3w-cand1)

- Preflight 12 / 12 (command 49baacf7b981). Source: the kept W world (built at cacb33e9). Read-only digest before and
  after: identical (`SOURCE_UNTOUCHED`). The copy was upgraded by 52 migrations (0235–0286), STEWARDSHIP and
  INTERPRETATION were made ACTIVE in the copy only, 6 ended episodes were derived, and the copy was dropped. The reference
  was read by the scorer only (diagnosis); no W content appears here or in production logic.
- USD 0.006392: STEWARDSHIP 24 requests (0.006382) plus one topic-embedding request for 34 topics
  (`STEWARDSHIP_TOPIC_EMBEDDING`, 0.00000988).
- 329 signals, 24 asks, 3 acts applied: one MERGE (LIKELY_DUPLICATE), one MOVE (TWO_MATTERS), one RETIRE (THIN_TOPIC).
  The consideration memory avoided 55 repeat asks.
- A1-C2 wrongful removals: 0 (removals 2, supported 1). A1-S1: 0 overturned.
- **A1-C5 97.6 %** (critical threshold 100 %): 6 of 195 kept person units are not where the reference keeps them.
  The dry-run report does not attribute the loss to one act, and the copy is not kept.
- **A1-C4 8.7 %** of the reference list (threshold ≥ 90 %); missing topics 0 % (threshold ≥ 80 %). FALSE_TOPIC 2 / 15
  resolved, DUPLICATE 0 / 8, MISSING 0 / 2.
- **GROUNDING_REVIEW was nominated for 13 false topics (and 15 true ones) and asked 0 times.** The per-run ask limit was
  spent on LIKELY_DUPLICATE and TWO_MATTERS signals. On W, F-3 has no effect.

### 5.4 Readiness assessment

| Condition | State |
|---|---|
| F-1 consent / lineage: positive and negative controls (0283, 0285; verify-0283, verify-0285 13 / 13) | MET (free) |
| F-2 A1-T3c created duplicates ≤ 5 % | **NOT MET** — 13.4 % (from 29.9 %) |
| §10.6 no regression: A1-T1, A1-A1, A1-T4 | **NOT MET** — 89.6 %, 90.4 %, 1 of 9 |
| F-3 false-topic recall | **NOT MET** — 0 / 3 on development; never asked on W |
| A1-C2 wrongful removals = 0 | MET (development and W) |
| A1-C5 = 100 % on W | **NOT MET** — 97.6 % |
| A1-C4 on W | **NOT MET** — 8.7 % |
| A1-L1 … L3 (lane E) | **NOT MET**; A1-L4 and A1-K2 met |
| Copy Gate | PROVISIONAL; it awaits the Product Owner (no new rows from F-1 / F-2 / F-3) |

**G4-E was not run.** The 3.00 reserved for it is unspent. Nothing was pushed, merged, migrated or activated on a hosted
environment. The real W world was not modified, and no holdout was opened.

### 5.5 Open with Stage 3 (owner: this task; not a successor's)
- The created-duplicate residual: the model establishes a facet beside a marked topic with a grounded difference.
- The guard's cost to discovery.
- GROUNDING_REVIEW starved by the per-run ask limit.
- THIN_TOPIC RETIRE is not bounded by the person-unit rule of amendment 9.
- The W dry run does not attribute A1-C5 losses to an act.
- Live reconciliation (A1-L1 … L3).
- The interpretation-path strand gap noted by lane G.
- Consolidation's establishments are unguarded.
- There is no per-item kept-apart read.
- The 0245 S1 principle note.

The Product Owner decides how these are taken up. No further paid run was made after this assessment.

## 6. Final corrective round (2026-12-21, "Final Focused Correction & Closure Directive")

The Product Owner authorized one final, narrowly scoped round from baseline 33b8feb9. It came with no paid spend, no
new evaluation and no new test runs, and existing evidence is reused.

- **F-1: CLOSED** (accepted as is; not reopened).
- **F-2, F-3, knowledge preservation and the A1-L3 measurement:** corrected as recorded in contract §7 amendment 10.
  Each improvement is expected, not measured.
- **Copy Gate: REJECTED and revised.**
  - Fixed UI strings use Simplified Modern Standard Arabic. Rows 1–26 were revised; conversational dialect is unchanged.
  - Row 5 no longer promises undo.
  - Reused approved strings, placeholders, reversibility and the historical and consent hashes are unchanged.
  - Every row stays PROVISIONAL. The consolidated document for approval is
    `QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_COPY_GATE_FOR_PO_REVIEW_v2.md` (reports folder).
- **Returned to the PO for the closure decision:** A1-L1 / A1-L2 (live reconciliation quality and scheduling), and the
  unmeasured state of A1-T3c, A1-T1, F-3 recall, A1-C5 and A1-L3 after this round.
- The other open items of §5.5 stay as recorded there.
- Spend is unchanged at USD 28.750295. No push, merge, hosted change, activation or W modification; Stage 4 not
  started. No further corrective round follows automatically.

### 6.1 Focused round (2026-12-21, PO "Targeted Quality Achievement & Execution Efficiency" clarification)

The quality objectives are unchanged, and Stage 3 is not closed. Base `d32f5e56`. USD 0.00.

- **Lane B (verified).**
  - A new worker spec proves the reserved ask: with a bound of 2 and two other signals competing, GROUNDING_REVIEW is
    asked, and the bound and the total asks are unchanged.
  - The validator spec proves a THIN_TOPIC RETIRE that sends a person unit to no topic is refused
    (THIN_PERSON_UNIT_UNPLACED). ANDEEL's units may still go to no topic, and MOVE / DETACH are untouched.
  - Focused specs pass: stewardship worker, validator, provider, duplicate guard, topic correction and knowledge
    corrections (101 / 101), plus the mobile world-correction controls (11 / 11).
- **Lane A (prompt v7: deterministic pins only).** Its effect needs model calls; no recorded response was made under v7.
  - Proposed targeted paid replay, not dispatched, about USD 0.40 (cap 0.60):
    - the 7 cases with the 11 residual created duplicates;
    - the discovery and absorption losses and the no-topic violation;
    - 2 distinct-topic controls.
  - The report gives the cases.
- **Lane C (no code change).**
  - Dominant cause: on almost every disputed item the live reading carries a label but no topic. `live_thread_ref` is
    null in 50/54 and 63/68 items; neither side has a topic in 37/54 and 34/68. With nothing to adopt, the model answers
    DURABLE_STANDS.
  - Every reconciliation row settled DONE before END, so the permit RETRY delays rows but is not the cause; widening
    `maxWaitMs` would not move A1-L1 or A1-L2.
  - The bounded correction needs a migration (re-defining `reconcile_settled_subject_v1` from 0271) and a PO choice for a
    label-only live reading against a durable topic. A proposal is returned to the PO.

### 6.2 Targeted evaluation and Lane C (2026-12-21, PO "Targeted Evaluation & Cognitive Freedom" and "Lane C Approval")

- **Lane A: targeted paid replay `s3t-v7`.**
  - Setup: interpretation v7, head cccbf7cc, the same profile as `s3t-cand1`; free preflight 16/16, command 022eb4d40f5c.
    14/14 ran; capHits 0; USD 0.419408 (cap 0.60).
  - Paired with `s3t-cand1` (v6) on the same 14 development cases, v6 → v7:

    | Measure | v6 | v7 |
    |---|---|---|
    | created duplicates | 11 / 36 (30.6 %) | 3 / 31 (9.7 %); ad-015 5 → 0 |
    | discovery | 24 / 30 | 28 / 30 |
    | false topics | 1 | 0 |
    | absorbed | 1 | 0 |
    | distinct pairs preserved | 5 / 5 | 6 / 6 |
    | no-topic case (ad-069) | violated | kept |
    | attribution | 140 / 170 (82.4 %) | 154 / 166 (92.8 %) |

  - Not over-conservative: discovery rose. The 3 remaining duplicates (ad-036, ad-028, ad-053) were already there under v6.
  - The cases were chosen for their failures, so there is regression to the mean, and each case ran once. The global
    A1-T3c (≤ 5 %) is not established; it needs the paired 53-case replay.
  - No restriction was simplified: the results give no sign that v7's sentence costs discovery.
- **Lane B: free simulated W dry run `s3w-v5sim`** (byte copy; source untouched; stand-in answers, so there is no model
  judgement).
  - GROUNDING_REVIEW was asked 8 times (0 in `s3w-cand1`).
  - 24 asks over 6 episodes: the bound of 4 is unchanged.
  - No acts, so A1-C5 100 % here is trivial. THIN_TOPIC protection rests on the deterministic spec.
- **Lane C: approved and integrated.** Fast-forward to 5e11a4bd: migration 0287 and consolidation prompt v5 (contract
  amendment 11).
  - The agent's checks on the identical tree:
    - tsc clean;
    - consolidation jest 105/105;
    - verify-0287 5/5;
    - verify-0278 17/17;
    - static migration tests 16/16, 14/14 and 10/10.
  - Model use of the new choices (A1-L1 / A1-L2) is unmeasured; a paid live rerun is not authorized.
- **Spend.** Cumulative USD 29.169703 of 35.50.

### 6.3 Final quality measurements (2026-12-21, PO "Final Quality Measurements & Closure Readiness")

Frozen candidate 3f80c5b5, template isr_s3i_tpl3 (0001–0287), all free preflights passing. The cumulative cap was raised to
USD 36.50 by the PO; the combined cap for the round was 2.80.

- **Lane A: paired 53-case replay `s3f-dev53` (USD 1.468699, guard-settled).** INCOMPLETE: 25 cases were clean, 28
  INCOMPLETE.
  - Cause, demonstrated from the lane ledgers: at 07:44:28–07:44:43 UTC, 53 requests failed with a transport TypeError
    within 4–7 ms. They never reached the provider and returned no usage. The guard booked each at its full reservation
    (USD 0.582). That left the 3 lane caps (0.50) exhausted, and the guard refused the later cases' requests before
    dispatch.
  - On the 25 clean cases, baseline → v6 → final:

    | Measure | Baseline | v6 | Final |
    |---|---|---|---|
    | A1-T3c | 40.3 % | 21.6 % | 16.7 % |
    | A1-T1 | 100 % | 93.0 % | 93.0 % |
    | A1-A1 | 95.6 % | 91.9 % | 91.2 % |

  - Distinct pairs, false and absorbed topics, and returns did not regress.
  - ad-015 has 5 duplicates in this run, against 0 in the targeted v7 run, with the same code: the run-to-run variance is
    large. Without ad-015, A1-T3c is 3 / 42 (7.1 %).
- **Lane B: live calls `s3f-call-ad013` / `s3f-call-ad065` (USD 0.459304 / 0.544876).**

  | Measure | ad-013 | ad-065 | Target |
  |---|---|---|---|
  | A1-L1 | 52.8 → 96.2 % | 70.1 → 89.9 % | ≥ 85 %: MET |
  | A1-L2 | 0 / 7 | 4 / 22 (18.2 %) | ≥ 90 %: NOT MET |
  | A1-L3 p50 / p95 | 213 / 261 ms | 2 / 147 ms | MET (the harness measurement correction, not a product change) |

  - LIVE_ADOPTED rose from 1 to 2 (ad-013) and from 0 to 7 (ad-065).
  - Both calls started in the same second and shared one output folder. Each call's artifacts were preserved separately
    (`calls\ad-013`, `calls\ad-065`). The shared stream journal of ad-013 is mixed, and no measure reads it.
- **Lane C: real-model W dry run `s3f-w` (USD 0.005116).** The source digest is unchanged.

  | Measure | Before | Now | Target |
  |---|---|---|---|
  | A1-C5 | 97.6 % | 100 % | 100 %: MET |
  | A1-C4 | 8.7 % | 4.3 % | ≥ 90 %: NOT MET |

  - GROUNDING_REVIEW was asked 6 times; the model answered "keep" (NONE) every time. 1 of 15 false topics was resolved.
  - Duplicates: 17 asked, 1 MERGE, 0 of 8 resolved. No wrongful removals.
- **Spend.**
  - Settled USD 2.477995; cumulative 31.647698 of 36.50.
  - Of the settled amount, USD 0.664 is guard reservations for failed requests (no provider usage recorded; billing
    unconfirmed).
- **Not done:** no further run and no code change.

### 6.4 Completion, financial reconciliation and Candidate B (2026-12-21, PO "Maximum Cognitive Freedom & Targeted Closure" and "Financial Reconciliation & Cognitive Freedom Continuation")

- **Evaluation guard.** The cumulative hard cap was raised to USD 37.00 (c833ac4f; a CAP_RAISES entry with the PO
  authority; tooling only).
- **Lane closure** (PO-authorized). 43 finished, inactive paid lanes were closed exactly as `isr-batch.mjs` closes its own
  (`closed`, `closedAt`, `closedBy`). Before closing, each one was confirmed to have no unsettled attempt and no write in
  the last 30 min.
  - Originals were backed up to `_work\spend-backup-20261221`; the audit is `_work\spend-lane-closure-20261221.json`.
  - Settled amounts and attempts are untouched. USD 4.312611 of unused cap was released (commitments only, not spend).
  - The two active completion lanes were refused by the tool and closed by their own batch.
- **Reconciled totals.**
  - The guard's ledgers now hold 90 paid states, all closed, settled USD 31.600023.
  - The recorded cumulative is USD 32.233284: 31.647698 + the completion run 0.585586.
  - The recorded figure exceeds the ledgers by USD 0.633261. USD 0.618650 of that predates 2026-12-20: Stage 1–2 spend
    recorded in the reports without a ledger file present. The higher, recorded figure stays the official cumulative.
- **Completion `s3f-dev53c`.**
  - 28/28 ran, INCOMPLETE 0, USD 0.585586, alone in 2 lanes, with a transport watcher.
  - There were 7 isolated AbortErrors (timeouts) and no burst.
- **Full 53-case result**, baseline → v6 → current candidate A:

  | Measure | Baseline | v6 | Candidate A | Target |
  |---|---|---|---|---|
  | A1-T3c | 29.9 % | 13.4 % | 10.1 % (8/79) | ≤ 5 %: NOT MET |
  | A1-T1 | 94.8 % | 89.6 % | 89.6 % | no regression: NOT MET |
  | A1-A1 | 94.3 % | 90.4 % | 91.9 % | no regression: NOT MET |
  | A1-T4 | — | — | 0 of 9 | 0 of 9: MET |
  | A1-S2 | — | — | 8/8 | MET |

  - A1-T2: 2 false topics. A1-T5: 0 absorbed. A1-T6: 16/16.
- **Candidate B** (E:\isr01-s3b, `intel/isr-01-s3-cognitive-freedom`, c0b04ab1).
  - Prompts interpretation v8, consolidation v6 and stewardship v6.
  - The creation-time guard's refusal is retired. 37 constraints were inventoried (class 1: 12, class 2: 7, class 3: 5,
    class 4: 13): 10 removed, 8 simplified, 19 kept.
  - The answer schemas and all class-1 invariants are kept.
  - tsc clean; 10 spec files 240/240.
  - Not adopted. The paid comparison awaits PO approval.

### 6.5 Cognitive freedom comparison, A vs B (2026-12-21, PO "Maximum Cognitive Freedom Comparative Evaluation")

- **Runs:** 20 paid runs; USD 0.470344 of the 0.70 cap.
  - Official cumulative: USD 32.703628 of 37.00. Free after reserves: 0.296372.
  - 0 TypeErrors, 5 isolated timeouts.
- **Candidates:** A 986cfa45 and B c0b04ab1, both unchanged during measurement. The tooling cap commit was cherry-picked
  onto B as 1202df6b.
- **Replay** (14 cases), A → B:

  | Measure | A | B |
  |---|---|---|
  | Discovery | 20/28 | 25/28 |
  | Attribution | 81.1 % | 87.9 % |
  | Duplicates | 8/29 | 13/40 |
  | ad-015 duplicates per run | 5, 5 | 6, 6, 6 |

  - Equal on both: distinct topics kept 4/4, no-topic control respected, 0 removals.
- **Cost:** +2.7 % for B; reasoning −2.6 %; latency equal.
- **W copy on B:**
  - 8 acts (A: 1); A1-C4 17.4 % (A: 4.3 %).
  - **A1-C5 93.2 %, FAILED** (critical). Two distinct matters were merged; rows and the as-of digest are intact.
  - Cause: stewardship v6 removed the merge evidence condition (the person's own words).
- **Status:** NOT adopted. Report: `..._STAGE3_COGNITIVE_FREEDOM_COMPARISON_REPORT_v1.md`.
- **Recommendation:** B with that single clause restored, re-measured on W.
- **Hypothesis:** lane C (0287 / consolidation v5) is the duplicate source; v7 had 3/31 duplicates on the same cases.

### 6.6 B+ final corrective round (2026-12-21, PO "Supported Cognitive Freedom & Closure"): closure WITHHELD

- **B+** (`2f9830c1`, stewardship v7) restores only "MERGE only when the person's own words show the two are the same
  matter". Targeted specs pass 40/40.
- **ad-015 trace** (existing artifacts): every surplus topic was established by interpretation; lane C never ran.
  - The §6.5 lane-C hypothesis is **refuted**.
  - No paths race, nothing bypasses the check, nothing rests on ANDEEL's words.
  - Interpretation payloads are not retained (an auditability gap).
- **W on B+:** A1-C5 **97.6 %, NOT MET** (critical 100 %).
  - Topics 19/19. Units 189/195: 6 units were moved out by a TWO_MATTERS MOVE (B's removed MOVE qualifier).
  - C2 0, Replay intact, C4 8.7 %.
  - USD 0.007432. Cumulative **32.711060 of 37.00**.
- **Not adopted; Stage 3 not closed.**
- **Option for the PO:** B interpretation/consolidation + A stewardship v5.
  - Replay evidence equals B's: the B replays made 0 stewardship calls.
  - W safety equals A's: C5 100 %.
- **Report:** `..._STAGE3_B_PLUS_FINAL_REPORT_v1.md`.

### 6.7 Final hybrid B-I / A-S and conditional engineering closure (2026-12-21, PO "Final PO Approval — Hybrid Candidate & Conditional Engineering Closure")

- **Final candidate** `ee041621`, integration branch: interpretation **v8** and consolidation **v6** from candidate B
  (c0b04ab1, the 11 non-stewardship files, unchanged); stewardship **v5** from A (identical to c6b99359). Migrations
  0001–0287, unchanged. No new semantics, prompts, layers or model calls.
- **Targeted verification:**
  - `tsc --noEmit` (isr-local) clean.
  - Version pins: v8 / v6 / v5.
  - 12 spec files 255/255 (interpretation, consolidation, stewardship); `node --check` on two scripts.
  - **Environment exception:** `stewardship.evaluation-entry.spec.ts` does not compile in the junctioned worktrees
    (`@andeel/runtime` does not resolve). It was not run, and no repair was started.
- **W confirmation, real model, isolated copy** (`hy-w`, USD 0.005466):
  - **A1-C5 100 %**: 19/19 topics, 195/195 units, names 34/34, rows kept.
  - Wrongful removals **0**; overturns 0.
  - **Replay as-of digest identical**; **source W untouched**.
  - A1-C4 4.3 %.
- **What was not measured.** The exact hybrid was not replayed end to end. Its replay quality is B's measured
  interpretation and consolidation (the 16 B replay runs made 0 stewardship calls). That is component evidence, **not an
  integrated validation**.
- **Lane closure (§5):** cmp-wb, bp-w and hy-w are closed through the audited mechanism, with no unsettled attempt. USD
  0.088378 of unused commitments was released. Audit: `_work\spend-lane-closure-20261221-w.json`. No paid lane is open.
- **Expenditure:** official cumulative **USD 32.716526 of 37.00**; ledgers 32.083266 (the known gap of 0.633260). Free
  after the G4-E (3.00) and E2 (1.00) reserves: 0.283474.
- **Backlog:** obligations admitted under BG-06, each NOT PASSED with its measured values: `QAN-BL-INTEL-33` (A1-T3c),
  `-34` (A1-T1), `-35` (A1-A1), `-36` (A1-L2), `-37` (A1-C4) and `-38` (interpretation auditability).
- **Recommendation: CONDITIONAL ENGINEERING ACCEPTANCE** of Stage 3. The closure itself is the PO's decision.
- **Still pending:**
  - Copy Gate v2: PROVISIONAL, a PO decision.
  - G4-E: not executed; its USD 3.00 reserve is kept.
  - Personal acceptance: DEFERRED TO FIE — NOT PASSED (`QAN-BL-INTEL-32`).
- **Principle carried into Stages 4–7:** supported cognitive freedom, evidence-grounded knowledge maintenance.
  - Give the model context, knowledge, evidence and capabilities before any new restriction.
  - Changes to established knowledge need the person's own words as evidence.

### 6.8 Stage 3 CLOSED — CONDITIONAL ENGINEERING ACCEPTANCE; Copy Gate approved; G4-E and integration authorized (2026-12-21, PO "Stage 3 Final PO Acceptance & ARC 1 Closure Directive")

- **Stage 3: CLOSED — CONDITIONAL ENGINEERING ACCEPTANCE.**
  - Final code `ee041621`; closure report head `1268bb6f`.
  - Interpretation v8, consolidation v6, stewardship v5. The hybrid architecture is approved.
  - The knowledge-safety results, the 255/255 targeted specs and the 25/25 governance tests are accepted.
  - `QAN-BL-INTEL-33` … `38` stay owned and NOT PASSED.
  - No further Stage 3 semantic optimization or corrective cycle is authorized.
- **Environmental exception (to verify in integration CI).** `@andeel/runtime` does not resolve through the junctioned
  worktrees' `node_modules`. Effects:
  - `stewardship.evaluation-entry.spec.ts` does not compile;
  - mobile `tsc` reports TS2307 on that module and the implicit-any errors that follow from it;
  - no error is in Stage 3 code.
- **Copy Gate v2: APPROVED WITH AMENDMENTS** (rows 3, 9, 21, 23 in Arabic). Rows 24–26 are model examples. Applied, with
  declared re-anchors in `isr01-s3-knowledge-corrections.test.tsx` and `w1a-01-conversation-core-contract.test.mjs`.
  Checks: contract test 18/18, mobile 7/7, api `knowledge-corrections.spec.ts` 26/26, api `tsc` clean. Gate record:
  [Copy Gate](QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_COPY_GATE_v1.md).
- **G4-E authorized once** on `ee041621`, hard cap USD 3.00 (the reserve). AH-A + LH; no AH-B; no second paid holdout
  attempt. Model instructions, scoring, thresholds and holdout cases are unchanged.
- **Push and PR authorized**, with one integration CI cycle. No merge before the PO reviews the integration and G4-E
  results.
- **T-2 (Stages 4–5):** an updated proposal is owed. The USD 70 figure is not authorized.
- **Stage 4 direction:** supported cognitive freedom, evidence-grounded knowledge maintenance.

### 6.9 G4-E: INCOMPLETE — ENVIRONMENTALLY INTERRUPTED — NOT PASSED; targeted CI closure (2026-12-21, PO "Stage 3 — Efficient Final Closure")

- **G4-E (once, on `ee041621`).**
  - It ran at head `15ad553c` (`ee041621` plus the preflight admission only), command `f918ab9f3951`, after a free preflight that passed 17/17 without opening the holdout.
  - The host slept at 13:50:11 UTC: 5 valid cases, 1 case stopped at its spend ceiling, 2 interrupted, 28 never started. USD 0.558669 settled.
  - Recorded INCOMPLETE — ENVIRONMENTALLY INTERRUPTED — NOT PASSED and owned as `QAN-BL-INTEL-39` (`HIGH`).
  - The five valid cases are reported there. They are not an acceptance sample.
  - Not done: no rerun, no resumed paid case, no AH-B, no candidate change, no criteria change.
- **API CI.** One genuine failure: `database/verify-migration-0127.mjs`'s declared server-only allow-list predates the four Stage 3 server functions of 0281 / 0282.
  - Smallest correction: a declared re-anchor naming them, held to the same rule (service_role only, empty `search_path`).
  - Main's own API CI (`30afe0b6`) fails later, at the S6-06 PostgREST media proof (P04); that failure is inherited.
- **Mobile CI.** The lint regression is fixed (`fbbb36c3`). The iOS build producer was not acquired by a hosted runner (capacity), so it is environmental.
- **iOS gates.**
  - World gate: all three jobs were not acquired by a runner (infrastructure).
  - Live call:
    - ITG-01 and ITG-02 PASS.
    - ITG-03 fails intermittently, because the gate sends `/proof/speak` once, before the uplink opens (a synchronization race). It failed the same way on Stage 2's run and passed on main.
    - ITG-T9 fails on main too (inherited).
    - Stage 3 changed no call, audio or uplink code.
- **No push, no merge before the PO's review.** No new paid test. Stage 3 intelligence is not reopened. No Stage 4.

### 6.10 Final bounded corrective round and G4-E continuation (2026-12-21, PO "ARC 1 / Stage 3 — Final PO Authorization")

- **0219 K2 — a runtime defect, corrected.**
  - **Cause.** 0281 edits `get_my_thread_knowledge_v2` (the app's topic sheet) in place and appended a `--` label in the middle of a line that continues with `AND b.unbound_sp IS NULL`. The filter was silenced, so a Reading unbound from a topic still answered on that topic's sheet.
  - **Correction.** The label is now a block comment, the smallest change. Rule M, owner isolation, the as-of / Replay readers and every other function are unchanged.
  - **Audit.** A catalogue audit after 0281–0287 found no other silenced code.
  - **Proof.** 0281's verifier now covers an unbound Reading. 0219's assertion is untouched and passes. With the original 0281, both fail (negative control).
- **Historical verifier re-anchors (declared).** Each new name keeps service_role-only reach, STEWARDSHIP mode gating and owner isolation.
  - 0222 / 0226: 0281's SPLIT establishment, executable by no role, inserts one topic, its Home and its dossier, and is reached by two service_role-only functions. 0287's reconciliation decision calls 0278's establishment.
  - 0240 / 0241 / 0242 / 0245: 0286's consideration read and writer.
  - 0127 / 0134: kept.
  - **Targeted rerun on a fresh CI-prepared database: 19/19.** 0259 completed in 467 s, so it passed, not assumed.
- **G4-E continuation.**
  - 30 cases ran under `g4e-arc1c` (`bfb3836b`, candidate `ee041621` unchanged; free preflight 17/17; keep-awake held). 0 failed, USD 0.560056. 6 finished runs were kept, not repeated, and the ceiling case is still recorded incomplete.
  - Combined: 35 of 36 valid. **NOT PASSED** (A1-T3 6.9 % > 5 %; A1-A1's baseline clause, A1-K3 and the judge / live / W / Replay rows not measured by this run). No safety finding.
  - Recorded in `QAN-BL-INTEL-39`. Weak semantic metrics stay with `QAN-BL-INTEL-33` / `-34` / `-35`, with no new development cycle.
- **G4-E expenditure.** USD 1.130502 of the USD 3.00 G4-E authorization: 0.570446 for the interrupted attempt (its lanes; corrected from 0.558669) and 0.560056 for the continuation. Official cumulative: USD 33.847028 of 37.00; guard ledgers 33.213768.
  - **The 0.633260 gap (unchanged).** It is recorded before the ledgers existed: 0.618650 of Stage 1–2 spend is in the reports with no ledger file surviving, and 0.014610 is rounding of recorded per-run figures.
  - **Usage-priced vs guard-booked.** The guard books reservations, so usage-priced cost is lower (ARC 1 before G4-E: 20.283149 usage-priced of 32.083266 guard-booked).
  - **Provider billing.** Not confirmed.
- **iOS exceptions (approved).**
  - ITG-03 is a gate synchronization race, owned as `QAN-BL-CI-15`.
  - The macOS-runner and World-gate jobs are infrastructure-missing evidence.
  - ITG-T9 stays inherited (`QAN-BL-CI-12`).
  - None is marked passed.
- **Replay exceptions (approved conditionally).** 0195 and 0207 fail identically on a main-identical local database with their verifiers unchanged. On GitHub they run before main's failing step (S6-06 P04, `QAN-BL-CI-14`), so main's CI passed them. They are local-environment failures; neither verifier nor Replay code was changed.
- **Not done.** T-2 is not approved; Stage 4 gets its own authorization. No Stage 3 reopening, no hybrid change, no hosted change, no ACTIVE activation, no Stage 4 work, no expenditure beyond the authorization.

### 6.11 Final CI disposition: migration filename censuses (2026-12-21, PO "Stage 3 — Final CI Disposition" §1)

- **Failure.** API CI on `d3776035` failed at `verify-migration-0194`: its exact migration filename census ended at 0280.
- **Scan.** A bounded scan found the identical stale census in 0195, 0196 and 0207. Every file citing 0280 without 0281 was inspected; 0171 ("280 characters") and the s8b-04 consent test are not censuses.
- **Re-anchor (declared).** In all four, exactly 0281 .. 0287 follow 0280. 0207's tail count goes 75 -> 82. No other assertion changes.
- **Local verification** (fresh CI-prepared database): 0194, 0195, 0196 and 0207 pass. 0196 fails without the re-anchor (in-place revert).
- **CORRECTION to §6.10.** 0195 and 0207 were classified there as local-environment failures. That was wrong. These censuses read the migration folder from the checkout, not from the database, so the "main-identical database" run still saw 0281–0287 on disk. Their failure was this same Stage 3 census omission. It is now corrected, and neither verifier nor any Replay code was otherwise changed.
- **ITG-08 on `d3776035`: a gate synchronization weakness, not a runtime regression** (owned as `QAN-BL-CI-16`).
  - The hold covered epoch 2 only. A `4008 SILENCE` close (no inbound frames from the simulator within the timeout) 3.2 s later resumed the call on epoch 3, which restored seq 6 and delivered events 7–9 as designed.
  - Stage 3 changed no voice, call, attention or transport code. No production change was made.

### 6.12 Integration closure: PR #439 MERGED (2026-12-21, PO "Stage 3 — Final Merge Authorization")

- **Merge.** PR #439 merged into main by a merge commit at the reviewed head `273686af09202ea5c937baf87a463640c2b74727`.
  Main is `580c84c31e991dc663fdc401dea8e64b3b3db8b2` (parents `30afe0b6`, `273686af`). The merged tree is identical to the reviewed head. No branch protection
  was changed, and no check was reported as passing that did not pass.
- **Final CI cycle on `273686af`** (the one authorized push; no manual run):
  - **Mobile CI:** success.
  - **API CI** (run 50901759449): every step passed except the S6-06 P04 PostgREST proof and the evidence-recording step after it. This includes the corrected historical verifiers, 0281–0287, the full Intelligence E2E and the Integrated Brain hardening. The failure is the one main shows. ACCEPTED for integration only; `QAN-BL-CI-14` and `QAN-BL-MATCH-07` (physical Introduction media erasure, a RELEASE BLOCKER) are unchanged.
  - **iOS Targeted Gate** (run 50901759343): ITG-01 … ITG-09 PASS, including ITG-03 and ITG-08, plus UT-1 and UT-2. ITG-T9 FAIL, the failure observed on main (`QAN-BL-CI-12`). The supplementary touch check UT-3 FAIL ("a tap on End did not draw the call entry again"); it is recorded, not passed (`QAN-BL-CI-12`). ACCEPTED as an integration exception.
  - **iOS World gate** (run 50901759510): the iPhone SE / 16e en cell failed only on X-PAN-ZOOMED, which is NOT TESTED because the measurement could not establish unambiguous node correspondence, the limitation main shows (`QAN-BL-CI-04`). The two iPhone 17 jobs were cancelled; that is missing evidence, not a pass. ACCEPTED for integration only.
  - Android and iOS build evidence from `d3776035` stays applicable: the last two commits changed only historical verifiers and documentation.
- **Final disposition.**
  - Stage 3: **CLOSED — MERGED WITH CONDITIONAL ENGINEERING ACCEPTANCE.**
  - ARC 1 independent acceptance: **NOT PASSED.**
  - Personal Product Acceptance: **DEFERRED TO FIE — NOT PASSED** (`QAN-BL-INTEL-32`).
  - `QAN-BL-INTEL-39`: carried forward to the FIE, its outstanding acceptance criteria unchanged.
  - The unresolved ARC 1 acceptance obligations move forward without reopening Stage 3.
  - No release blocker is closed by this integration. No hosted activation or production release is authorized.
  - Stage 4 stays governed by its own PO authorization and reconciles on `580c84c31e991dc663fdc401dea8e64b3b3db8b2`.
- **Post-merge records.** This closure is documentation only. It is kept LOCAL on `docs/isr01-stage3-post-merge-closure` for the next appropriate integration: no separate PR, no CI.
