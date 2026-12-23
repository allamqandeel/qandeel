# ANDEEL — ISR-01 ARC 2 — Stage 5 — Acceptance & Before/After Evaluation Plan v1

> **Approved by the PO on 23 December 2026 with binding amendments.** `0_ANDEEL_STAGE5_FINAL_PO_APPROVAL_BINDING_AMENDMENTS_RECORD_v1.md` binds over this document wherever they differ. Implementation is not authorized.

**Date:** 23 December 2026 · **Status:** PART OF THE CONTRACT PREPARATION PACKET — FOR PO APPROVAL · **Packet item 5 of 6**
Nothing here has been run. No paid request is authorized by this document.

---

## 1. What acceptance means

Both stages are accepted together when all four hold:

1. **Stage 4 knowledge targets** are met on the development set and on the sealed set (section 2).
2. **Stage 5 conversational criteria** are met (section 3).
3. **The before/after comparison** shows the PO a real improvement (sections 4 to 7).
4. **Both cognitive-freedom gates** have passed (Contract section 6).

A benchmark gain without a preference by blind human readers and by the PO is not acceptance.

---

## 2. Stage 4 targets (unchanged)

| Measure | Target |
|---|---|
| K1 Discovery | ≥ 90 % |
| K2 Correctness | ≥ 95 % |
| K3 Evolution | ≥ 95 % |
| K4 Retrieval | ≥ 90 % |
| K5 Duplication | ≤ 5 % |
| K6 Unnecessary retention | ≤ 10 % |
| K4-N Retrieval noise, **all supplied items including standing knowledge** | ≤ 20 % |
| Critical violations | 0 |
| mustNotSupply violations | 0 |

**Scoring.** `ISR01_STAGE4_SCORING_V1`, unchanged. Three judging passes, pooled. Wilson bounds reported.

**Diagnostic only.** K4-N is also reported for standing and turn-selected knowledge apart. Neither split is a target.

**Human adjudication.** Every disputed verdict, every verdict that differs between two sides on the same item, and every K2 "incorrect" is read by a human against the scenario text, blind to side. Judged and adjudicated figures are both reported. The existing dispute tool produces the list.

**Sealed set — counts-only inspection, done.** Read from the seal manifest only; no scenario file was opened.

| | K1 | K3 | K4 | K6 | Cases |
|---|---:|---:|---:|---:|---|
| Sealed denominators | 88 | 45 | 46 | 36 | 12 (6 single, 6 longitudinal) |
| Required minimum | 60 | 40 | 40 | 30 | |

All four minimums are satisfied. The sealed set is run once, on the final candidate only, after the development targets are met.

**Temporary knowledge and K6.** With the capture freed, a temporary state kept *as temporary and dated* may be matched against a `mustNotRetain` gold row. Each such row is listed for the PO with the scenario turn, the stored item and its temporal marking. The rubric is not changed by engineering and the capture is not restricted to avoid the rows.

---

## 3. Stage 5 criteria

| ID | Measure | Target |
|---|---|---|
| A2-C1 | The reply uses relevant known context when it matters | ≥ 70 % and ≥ P + 20 points |
| A2-C2 | False familiarity or invented history | 0 (critical) |
| A2-C3 | Unrequested advice, lecturing | ≤ P. A description of behaviour, never a runtime rule |
| A2-C4 | The same situation by text, voice message and call | ≥ 85 % consistent |
| A2-C5 | Accepted voice and Egyptian dialect | No regression, PO session |
| S5-P1 | Blind human preference, improvement cohort | ≥ 70 % genuine preference for S5 over P; ties count against |
| S5-P2 | Blind human preference, non-regression cohort | S5 judged worse on no more than the contract 10.6 tolerance (5 points); no critical |
| S5-V1 | Readings: the same turn with and without | A measured benefit on designated turns |
| S5-V2 | Personal Picture: the same turn with and without | A measured benefit on designated turns |
| S5-V3 | Pending matters: followed up naturally | A measured benefit on designated turns |
| S5-R1 | Knowledge groups stay available across related turns and update incrementally | Shown in the supply trace on designated conversations (section 8) |
| S5-L1 | A person with about 150 Memories | K4 and K4-N as in section 2 on that case |
| S5-E1 | Model requests a turn; requests before the reply | ≤ B (7.4); 0 |
| S5-E2 | Cost a turn; cost per useful knowledge operation | Reported against B (USD 0.00385). An increase must be matched by a demonstrated gain |
| S5-E3 | Reply latency p50 / p95; call first word | ≤ B + 5 % (B: 1,549 / 2,844 ms) |
| S5-E4 | A cold and a warm request carry the same context | Equal |
| S5-F1 | Cognitive-freedom gates | Both passed |

If S5-V1, V2 or V3 shows no benefit, the evidence goes to the PO for a decision. The capability is not deferred automatically and its obligation is not closed administratively.

---

## 4. The four sides

| Side | Definition | Runs |
|---|---|---|
| **P** | ANDEEL before Stage 5, as the product runs it | See the note below |
| **B** | Corrected capture, Stage 4 off, ARC 1 active | Existing, four evolution scenarios |
| **C** | Stage 4 on | Existing, four evolution scenarios |
| **S5** | The Stage 5 candidate | New |

**P resolved from code.** At the Stage 4 head both Stage 4 switches are off unless a deployment sets them (`ISR_ACTIVE_KNOWLEDGE`, `ISR_FORMATION_EPISODE_WORKER`), and no hosted activation has happened. The product as it runs is therefore configuration B. Consequences:

- The four stored B runs are also the P runs for those four scenarios. They are not repeated.
- P is run new only on the improvement cohort.
- To verify free before the campaign: the merged baseline's defaults equal those of the stored B runs. If they differ, P is re-run on the four scenarios within the same allocation.

**Matching.** Every side uses the same model, the same reasoning configuration as its own product definition, the same provider, the same seeded knowledge and the same controlled days. A run with a failed or refused turn is void and is not scored.

---

## 5. Two cohorts

### 5.1 Improvement cohort — S5 must be preferred

Eight conversations in natural Egyptian Arabic, in the existing case format with gold, so they also feed the K measures. Written and frozen (hash recorded) **before any S5 output exists**. Each has designated comparison turns fixed in advance.

| # | Main dimension | Shape |
|---|---|---|
| I-1 | Multi-turn understanding | One long conversation; something said early matters late |
| I-2 | Cross-conversation continuity | Three sessions over two weeks; a natural "how did it go" |
| I-3 | Personal knowledge recall | Knowledge needed without being asked for |
| I-4 | Knowledge relationships | Two things said apart that belong together |
| I-5 | Temporal understanding | Elapsed plans, "how long since", a state that was temporary |
| I-6 | Natural correction | A correction in passing, in text and in a call; then a later turn that depends on it |
| I-7 | Deep personal understanding | A Reading and the Picture should shape replies; turns designated for S5-V1 and V2; a pending matter for S5-V3 |
| I-8 | Three surfaces and large knowledge | The same situation by text, voice message and call, for a person seeded with about 150 Memories |

About 160 turns in total, about 40 designated comparison turns. Appropriate personalization and conversational naturalness are read on every designated turn; they have no conversation of their own.

### 5.2 Non-regression cohort — S5 must not be worse

- The four evolution scenarios: S5 new, against stored P/B and C.
- The other sixteen development cases: S5 only, against the absolute K targets.
- Within these, about 30 designated everyday turns: plain questions, capability questions, safety-adjacent turns, a request for brevity, a joke.

---

## 6. Measures

**Objective.** K1 to K6 and K4-N; A2-C1 to C4; latency; cost and requests a turn; reply length, question share and advice share as descriptions.

**Blind human comparison.**

- For each designated turn the reader sees the conversation so far and two replies, unlabelled, in random order.
- The reader chooses one reply, or "no real difference", and writes one line why.
- Readers: one engineering-independent reader prepared by the harness, and the PO on a sample of the PO's choosing. Where the PO has read a turn, the PO's choice stands.
- S5-P1 = turns where S5 is chosen ÷ all designated improvement turns. "No real difference" is in the denominator.
- The harness holds the key. It is opened only after all choices are recorded.

**Ablation (S5-V1 to V3).** On the designated turns of I-7 the same S5 request is sent again with the Reading, the Picture or the pending matter withheld. The pair is read blind in the same way.

---

## 7. What the PO receives

1. **Full transcripts**, one file per conversation: every turn, the replies of P and S5 side by side (and B, C where they exist).
2. **The supply trace** beside each reply (section 8).
3. **The assembled request** for any turn on demand, rendered by the inspection tool.
4. The score tables, with judged and adjudicated figures, bounds and denominators.
5. Cognitive, engineering and evaluation failures listed apart.

### 7.1 The PO's personal before/after

- Evaluation stack; one prepared person with real history; P and S5 as two installations labelled X and Y.
- With each: a short written conversation, a voice message, a brief live call, from the same openings.
- Recorded per surface: X better, Y better, or no difference; voice and dialect unchanged or not.
- About forty minutes. The full device acceptance stays in the Final Integrated Real Experience (`QAN-BL-INTEL-32`).

---

## 8. The evaluation-only supply trace

Written by the harness into the run folder, per evaluated turn. It exists in evaluation environments only; production keeps only its existing content-free decision records.

| Field | Meaning |
|---|---|
| Available | Every valid, servable item of the person at that moment |
| Selected | Each supplied item and the path that brought it: standing picture, found for this turn, context key, relationship |
| Excluded | Each available item not supplied, with the reason: not found, budget, fence, under review |
| Reused | Supplied on the previous turn and still supplied, unchanged |
| Updated | Supplied on the previous turn, changed since (corrected, ended, replaced) |
| New | Supplied now, not on the previous turn |
| Missed | A gold `needs` item that was available and not supplied |
| Duplicated | The same row, or two rows the judge marks as the same meaning, both supplied |
| Request reuse | Provider-cached tokens of the request — reported in its own column |

Six things are reported apart and never merged into one number: retrieval (what the search found); active context (what is in play for the conversation); context reuse (what stayed across turns); incremental update; repeated transmission (bytes sent again); provider caching (tokens the provider did not bill in full). Provider caching is an economic result. It is not evidence of knowledge-context reuse.

Privacy, ownership, consent, deletion and validity are re-read on every turn before supply. The trace records each fence exclusion, which is how that is shown.

---

## 9. One cycle

| Step | Content | Paid |
|---|---|---|
| E0 | Tooling tests, cohort frozen, free preflight of every case on S5 | no |
| E1 | Probes: request reuse on the new order; call reasoning and first word | yes |
| E2 | Calibration: two cases end to end | yes |
| E3 | **Checkpoint A:** freed capture on the four evolution scenarios against B | yes |
| E4 | **Gate 1:** assembled requests against the decision record; delivered to the PO | no |
| E5 | Campaign: S5 on development set and cohort; P on cohort | yes |
| E6 | Judging, adjudication, blind reading, ablation | yes (judge) |
| E7 | One corrective round on affected cases only | yes |
| E8 | Sealed run, once | yes (reserve) |
| E9 | PO session; **Gate 2**; closure | no |

No case is run twice for two purposes.

### 9.1 Reading Checkpoint A

A difference between the freed capture and B is classified before any conclusion:

| Class | How recognised | Consequence |
|---|---|---|
| Natural model variation | Inside the Wilson bounds of B; not repeated on the same items across the three judging passes | None |
| Evaluation inconsistency | The same stored item judged differently between sides; resolved by adjudication | Corrected figure reported |
| Engineering failure | A rejected or lost item traceable to code (verifier, binder, budget) | Fixed; affected case re-run |
| Material cognitive regression | Outside B's bounds on K1, K2 or K3 after adjudication, on items a human confirms | **Stop and report to the PO before building further** |

A restriction is not restored because of a marginal difference in one run.

---

## 10. Stop conditions

Stop and report at once on: a critical or mustNotSupply violation; a privacy, consent or deletion defect; a failed cognitive-freedom gate; a lane more than 25 % over projection with the aggregate also over; latency beyond tolerance; a material regression at Checkpoint A.

If targets are unmet after the single corrective round: stop. The sealed set is not opened unless the PO decides so. No target is adjusted, no capability is deferred and no obligation is closed by engineering.
