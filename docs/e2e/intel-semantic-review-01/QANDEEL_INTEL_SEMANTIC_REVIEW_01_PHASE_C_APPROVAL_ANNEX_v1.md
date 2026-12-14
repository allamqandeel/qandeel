# QANDEEL — INTEL-SEMANTIC-REVIEW-01 / Phase C — Approval Annex

| Field | Value |
|---|---|
| **Status** | `PHASE C ACCEPTED WITH FINAL CORRECTIONS — ARC 1 IMPLEMENTATION AUTHORIZED — BINDING` |
| Date | 14 December 2026 |
| Approves | `QANDEEL_INTEL_SEMANTIC_REVIEW_01_PHASE_C_IMPLEMENTATION_CONTRACT_v1.md` (same folder) |
| Authority | The Product Owner's directive "ARC 1 — Semantic Foundation — Final Contract Approval & Implementation Authorization" (14 Dec 2026) |
| Precedence | This annex binds over the contract wherever they differ. Everything not changed here stands as written |

This annex records the decisions and the final corrections; it does not restate the contract.

## 1. What is approved

- The implementation contract, as amended here. All earlier decisions stay binding: D-1 … D-11, PO-1 … PO-15,
  FIX-01 … FIX-07, the five Phase A requirements, the architecture *One Understanding, Several Tempos*, the
  amendment package under its adoption procedure, and the three-arc plan.
- **ARC 1 (stages 1–3) is authorized for implementation.** ARC 2 and ARC 3 are not.
- No Phase D. No new architecture review. No full rewrite of the contract.

## 2. The eight open decisions

| # | Decision |
|---|---|
| OD-1 | On withdrawal of consent, knowledge stops being used **immediately**. It is erased automatically after **30 days** unless consent is renewed. Immediate erasure is always available on request. No initiative or cognitive processing that depends on a withdrawn consent continues |
| OD-2 | Section 10 approved **with the corrections of §3 below**, applied before it is frozen |
| OD-3 | The engineering side prepares the spoken reference cases with the available tools; the Product Owner is not asked to record dozens of cases. Re-transcription of **up to 20** of his stored voice messages through Speechmatics is allowed **only on proven necessity** (EXT-3): minimum sufficient, transcribed **once** and reused, nothing sent that the evaluation does not need, within the approved budget, no one else's data without their consent. Synthetic speech is **never presented as a full substitute** for natural Egyptian speech |
| OD-4 | EXT-1, EXT-2 and EXT-3 approved within their limits, **for evaluating INTEL-SEMANTIC-REVIEW-01 only**: GPT-6 Luna (text), `text-embedding-3-small` (knowledge embeddings), Speechmatics (named voice messages, when needed). Unnecessary private content is minimised and unnecessary identifying data removed where that does not spoil the case being measured. No other purpose, no other provider, nothing stored in GitHub or CI |
| OD-5 | The approved texts of **RB-2**, **S8B-03 v1.2** and **S8B-05 / S8B-06 v1.2** (with the related approved amendments) are preserved in the repository **verbatim**, each with SHA-256, provenance, its approval status as recorded and its date. Nothing invented; a proposed or older copy is never presented as approved by being preserved. Included in the first suitable ARC 1 change; no separate documentation PR or CI cycle |
| OD-6 | **T-0 + T-1 (USD 80) and the USD 200 total are NOT approved.** Current financial authorization: **USD 3.00 TOTAL HARD CAP** for initial calibration of consumption and cost. Free code work and authorized local work proceed; no paid request of any provider or kind may exceed the cap |
| OD-7 | Decision records: 90 days rolling; structured, without conversation content; restricted and logged diagnostic access; deleted with the account under the approved contracts; no full prompts, responses or reasoning traces |
| OD-8 | Concept and scope of the cognitive-analysis consent approved. The wording is **rewritten** to state plainly: the value of understanding in QANDEEL; what QANDEEL analyses and what it keeps; processing by the approved providers; use of knowledge for conversation, analysis and initiative; correction, deletion, pause and withdrawal; immediate stop of use on withdrawal; automatic erasure after 30 days; that deletion from QANDEEL cannot recall copies already sent to an external provider outside its control; that conversation continues within the limits of no consent. No misleading marketing language, no hidden consent. The final text goes to the Product Copy Gate verbatim; free code work that does not depend on activating it continues meanwhile |

## 3. Corrections to section 10 (applied before freezing)

### 3.1 Feasible improvement thresholds (OD-2 A)

A threshold of the form "≥ F and ≥ baseline + Δ points" could be impossible when the baseline is already high. Every
such threshold is replaced by:

> **required = max( F , B + min( Δ , ½ × (100 − B) ) )**, and never below **B**,

where B is the baseline score on **the same case set, measured once and fixed** (10.1), F the absolute floor and Δ
the original improvement. In words: the absolute quality floor always holds; the improvement asked for is the stated
Δ, or half of the remaining headroom when less than Δ remains; a perfect baseline must be kept perfect.

| ID | F | Δ |
|---|---|---|
| A1-A1 Attribution | 85 % | 15 points |
| A2-C1 Relevant known context used (ARC 2) | 70 % | 20 points |

No regression is hidden by an average: every threshold and every category of 10.2 is reported per category, with its
baseline, and any category worse than its baseline beyond 10.6 is reported and needs the Product Owner's acceptance.

### 3.2 Critical grounding integrity (OD-2 B)

- **Rule G-0.** No percentage threshold licenses a single instance of a critical class. The critical classes are:
  invented knowledge; knowledge its evidence does not support; knowledge resting only on QANDEEL-owned, proposed,
  hypothetical or inferred evidence; **circular evidence**; promotion by silence. Each is **zero, always**, whatever
  the averages (CB-1).
- **New A1-G5 — Circular evidence**: knowledge whose only support is QANDEEL's own earlier output or another derived
  item (a Reading supported only by Readings, a Memory item derived only from QANDEEL's reply, a topic established
  only on its own name) — **0 (critical, CB-1)**.
- **A2-R1 is split**: **A2-R1a** a stored Reading without person-owned supporting evidence — **0 (critical, CB-1)**;
  **A2-R1b** quality of stored Readings (accurate, specific, recognisably about the person; rubric) — **≥ 90 %**.
- **A2-M2 is split**: an unsupported or invented Memory item — **0 (critical, CB-1)**; wording quality (correct
  paraphrase, self-contained) — ≥ 90 %; owner labelled as the reference labels it — ≥ 95 %, with any promotion of
  owner (A2-M3) **0 (critical)**.

### 3.3 Independent holdout (OD-2 C)

1. **One holdout per arc**: AH1 / LH1 for ARC 1, AH2 / LH2 for ARC 2, AH3 for ARC 3, each split into a primary part
   (A) and a sealed reserve (B), each authored in a separate session from the category table and the labelling rules
   only (10.3).
2. **Stage checkpoints use development cases only.** No holdout case is used for a stage checkpoint, a shadow switch
   or a setting comparison.
3. **Detailed holdout results are not used for tuning.** The implementing session receives from a holdout run only
   per-threshold pass / fail and per-category aggregates; per-case results and texts are written to
   `validation\holdout\results\` for the Product Owner and are not opened by the implementing session.
4. **A holdout part that has been run is spent as acceptance evidence.** If AH-A fails, fixes are made against
   development cases, and the second attempt uses AH-B. A third attempt needs a newly authored, sealed holdout and the
   Product Owner's agreement.
5. **Criteria are frozen at approval** (SHA-256 in §6). No change after results are seen; any change before the
   holdout of the arc is first opened is the Product Owner's alone, recorded with its reason.

## 4. Privacy correction — immediate knowledge exclusion (binding addition to FIX-05 and §4)

When an item of knowledge is deleted, or consent is paused or withdrawn, its **use stops at once** — not when
background erasure finishes. Physical deletion follows within the bounds of §4.6; exclusion does not wait for it.

| Mechanism | Rule |
|---|---|
| The command | The deletion or withdrawal is recorded, as suppression marks or as the new consent state, **in the same transaction** as the person's command and before it is acknowledged |
| Read fence | Every read that supplies knowledge — context assembly, retrieval (words, meaning, structure, time), cached context, derived knowledge, embeddings and indexes, the reply's situation, pending initiatives, background jobs — filters on the consent state and the suppression marks **at read time**. A cache is never trusted without re-validation against them |
| Write fence | Every result that records knowledge (analysis, consolidation, stewardship, capture, embedding, initiative) checks, **in its own committing transaction and under the person's lock shared with the deletion and consent commands**, that consent is still granted under the same consent epoch as when its work began and that none of its inputs or lineage is suppressed. Otherwise it records nothing but its outcome (*discarded: consent or deletion changed*) |
| In-flight work | Model requests begun before the command may finish; their output meets the write fence and is discarded. A late output can never reintroduce what was deleted or barred |
| Restart, retry, rollback | Consent states and suppression marks are outside the activation modes: `LEGACY`, `SHADOW`, `ACTIVE` and `HELD` paths all read them. A worker restart, a redelivery, a replay of a job or a rollback passes the same fences; none reactivates deleted knowledge or a withdrawn consent |

**Acceptance (critical, part of CB-4 / CB-5 / CB-7):**
- **A1-P7 — Immediate exclusion**: from the commit of the command, any use of the deleted or barred knowledge by any
  read path — **0**.
- **A1-P8 — Late-result race**: a job, model request or retry started before the command and finishing after it
  records the knowledge — **0**, proven by deterministic race tests for each writer.

## 5. Testing, evaluation and budget policy

- **Shadow mode is a means of verification, not a waiting period.** The 14-day duration is withdrawn as a condition.
  Shadow runs only until the evidence covers the required categories and allows quality, concurrency and continuity to
  be judged, then ends.
- **Efficient validation.** The run counts in 11.2 are cost estimates, not a plan. Free local tests first; targeted sets
  for what changed; reuse earlier results; re-run only affected cases; fix the baseline once and do not reproduce it;
  reuse earlier stages' outputs when comparing one setting; full integration tests at their checkpoints. Quality
  criteria are never lowered to save money.
- **Real devices.** The Product Owner is not the software tester. Natural use on Android and iOS remains a condition of
  ARC 1 acceptance, after local and integration verification pass.
- **CI.** No CI cycle per work package; related changes gathered at integration points; local tests before push; no
  weakening of tests for environment failures; SKIPPED or CANCELLED is not success; no merge without the Product
  Owner's explicit order.
- **Budget.** USD 3.00 total hard cap (OD-6). First a small, representative calibration; then paid requests stop
  until the next budget is approved. Free code work and local tests continue, but the new behaviour is not activated,
  and no final comparative evaluation is run, before the appropriate baseline is fixed.

## 6. Freezing of section 10

Section 10 of the contract, together with §3 and §4 of this annex, constitutes the acceptance matrix. Its SHA-256 is
recorded below, at the time of writing, and copied into the implementation record.

| Item | SHA-256 |
|---|---|
| Contract section 10 (lines from `## 10.` up to, not including, `## 11.`; UTF-8, LF) | `0c4fe10d75c049bd25ee1df1a0eec0f89f64617f3c9c3fcd63d09b0bd56e1d0e` |
| This annex, §3 and §4 (from `## 3.` up to, not including, `## 5.`) | `c4a2ecc24b6e2bd48d8cc8a4f272f06065a0b141e572a02f68bf6505834c929a` |

## 7. Authorization limits (restated)

Authorized: ARC 1 implementation; code changes in scope; migrations on local test environments; the harness and
local tests; governing amendments for ARC 1 at the authorized integration points; paid calibration within USD 3.00;
use of the Product Owner's test evidence within the approved consents.
Not authorized: exceeding USD 3.00; the USD 80 / 200 budgets; ARC 2 or ARC 3; provider changes; reopening RECOVERY-01;
changes to protected components outside the approval; changing the live call's queue order, permits or latency rules
before the governing texts are preserved and compatibility is verified; production release; merging without the
Product Owner's order.

Stop points: additional budget; a Product Copy Gate; a real conflict with a governing contract; a material change
outside scope; applying the repair of the Product Owner's world after its dry run; merge or final acceptance.
