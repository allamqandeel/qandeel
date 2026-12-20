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
