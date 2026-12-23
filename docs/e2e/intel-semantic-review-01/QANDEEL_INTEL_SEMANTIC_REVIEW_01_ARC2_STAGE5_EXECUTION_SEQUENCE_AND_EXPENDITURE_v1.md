# ANDEEL — ISR-01 ARC 2 — Stage 5 — Execution Sequence, Checkpoints & Expenditure v1

> **Approved by the PO on 23 December 2026 with binding amendments.** `0_ANDEEL_STAGE5_FINAL_PO_APPROVAL_BINDING_AMENDMENTS_RECORD_v1.md` binds over this document wherever they differ. Implementation is not authorized.

**Date:** 23 December 2026 · **Status:** APPROVED — the order of steps, the gates before each paid path and the expenditure table are replaced by section 8 of the binding amendments record; engineering ceiling 54 hours · **Packet item 6 of 6**
Ceilings, not targets. Nothing starts before: verified Stage 4 merge; contract and Copy Gate approval; explicit execution authorization.

---

## 1. Sequence

Engineering hours are effort. Elapsed time is longer where a paid lane or a CI cycle runs, and shorter where lanes run side by side.

| Step | Content | Depends on | Hours | Paid |
|---|---|---|---:|---|
| S0 | Branch from merged main; confirm P's defaults equal the stored B runs; record approvals | Stage 4 merge | 1 | no |
| S1 | Evaluation tooling: request inspection, supply trace, census test, improvement cohort written and frozen, blind-reading sheet | S0 | 5 | no |
| S2 | Formation: capture freed, migration `0291`, deeper pass mid-conversation, pending matters, what the capture can see | S0 | 9 | no |
| — | **Checkpoint A** — freed capture against B on the four evolution scenarios | S1, S2 | | yes |
| S3 | The request: instruction text, order, budgets, the moment, plain knowledge and understanding, removal of the Recommendation, Question and empty Human Intelligence blocks, one reasoning profile | S0, Copy Gate | 10 | no |
| S4 | Supply: keyword gate and word containment removed, key decay, standing picture from Luna's importance, held context across turns | S2 (importance) | 7 | no |
| S5 | Surfaces: one builder, zone on voice messages, call window; Part A (true Memory text, outcomes returned, false "already acted" corrected) | S3 | 5 | no |
| S5-B | Part B, if approved: confirmation line, pending-state opener, call read | S5 | 6 | no |
| — | **Probes** — request reuse in the new order; call first word with reasoning and with larger windows; `low` against `medium` | S3, S5 | | yes |
| — | **Gate 1 / Checkpoint B** — assembled requests and decision record to the PO; history budget confirmed | S3–S5, probes | | no |
| S6 | Campaign, judging, adjudication, blind reading, ablation, transcripts | Gate 1 | 6 | yes |
| S7 | One corrective round, affected cases only | S6 | 2 | yes |
| S8 | Sealed run; PO session; Gate 2; closure record and backlog dispositions; one integration cycle | S6, S7 | 3 | yes (reserve) |
| | **Total without Part B** | | **48** | |
| | **Total with Part B** | | **54** | |

### 1.1 What can run side by side

- S1 and S2 touch different files (scripts against API and database).
- S3 (model-router, conversation) and S4 (memory) touch different modules once S2's importance change is in.
- Evaluation lanes run in parallel under the existing lane planner and its per-lane cost guard.
- One writer per set of files. One integration cycle at the end; no CI run per step.

### 1.2 Local verification before any push

Targeted tests per step. Before the first push of the branch: the whole API preflight chain, every root contract test, the migration replayed from zero on PostgreSQL 17, and the task-closure governance contract. One CI cycle is planned; a second only for a targeted correction. A running CI job is never cancelled.

---

## 2. Checkpoints

| Checkpoint | Question | If no |
|---|---|---|
| **A** | Does the freed capture keep B's strength? Differences are classified as variation, evaluation inconsistency, engineering failure or material regression (packet item 5, 9.1) | Material regression: stop, report to the PO. Nothing is restored on a marginal difference |
| **Probes** | Is the request reused by the provider in the new order? Does the call keep its first-word time? | Report cost at realistic lengths before the campaign; call stays as today |
| **Gate 1 / B** | Do the actual requests match the decision record and the approved text? | Stop until they do |
| **After S6** | Are the targets met on the development set and the cohort? | One corrective round on affected cases |
| **After S7** | Still unmet? | Stop. Report what and why. The sealed set stays closed unless the PO decides |
| **Gate 2** | Does the final state match the record? | No closure |

---

## 3. Expenditure

| Lane | Turns (about) | Expected USD |
|---|---:|---:|
| Probes: reuse, call first word, `low` against `medium` | 60 | 0.25 |
| Calibration (two cases) and Checkpoint A (four evolution scenarios, S5 capture) | 130 | 0.50 |
| S5 on the remaining development cases and the improvement cohort | 410 | 1.55 |
| P on the improvement cohort | 160 | 0.60 |
| Judging in three pooled passes; conversational judging; ablation turns | — | 0.60 |
| One corrective round | 150 | 0.55 |
| Sealed run with judging — **reserve, usable for nothing else** | 290 | 0.95 |
| Margin | | 0.15 |
| **Expected** | | **5.15** |
| **Ceiling** | | **6.00** |

- Basis: USD 0.00385 a turn measured for B, with an allowance for longer history.
- Saved against Proposal v2: P is not re-run on the four evolution scenarios, because the product's default configuration is B's and those runs exist.
- Cumulative ISR-01 after Stage 5 at the ceiling: 36.62 + 6.00 = 42.62, inside 43.00.
- Each lane stops itself at 25 % over its projection when the aggregate is also over.
- Paid modes run only on the PO's dispatch authorization, lane by lane as today.

---

## 4. Stop conditions

Stop and report at once on:

- a critical or mustNotSupply violation;
- a privacy, consent, ownership or deletion defect;
- a failed cognitive-freedom gate;
- a material cognitive regression at Checkpoint A;
- latency beyond tolerance;
- a change that would need a new model request, engine, store or restriction;
- expenditure reaching the ceiling, or the timebox reached with material work unfinished.

In the last case the report states what is complete, what is not, the evidence, and the decision asked of the PO. Work does not continue on its own authority.

---

## 5. Standing boundaries

- No hosted activation in this stage.
- No interference with Stage 4 integration; implementation begins only after its merge is verified.
- Candidate D stays unselected; neither of its changes is reintroduced.
- No private knowledge is logged in production for the sake of evaluation.
- The laptop is not shut down unless the PO's newest instruction says so.
