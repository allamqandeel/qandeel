# ANDEEL — R2 Final Report, v1 (2026-12-30)

**Status:** superseded the same day by the [closure report](ANDEEL_R2_CLOSURE_REPORT_v1.md); kept for the evidence of sections 2 to 4. **Cost:** USD 0.00. No product code or migration changed.
**Decision followed:** [2026-12-30](ANDEEL_R2_WP1_WP2_MERGE_APPROVAL_PO_DECISION_2026-12-30.md). Earlier results: [comparison report](ANDEEL_R2_PROGRESS_AND_COMPARISON_REPORT_v1.md).

## 1. The merge of WP1 and WP2

- Pull request 449 was pointed at `main` and merged at its tested head `62369e61`, as `af4412b0`.
- The content is identical before and after: Git tree `f2f0a05b` for the tested head, the prepared merge and `main`.
- Every commit of 447 and 448 is in `main`. GitHub marked 447 as merged by itself; 448 was closed. No branch or evidence was deleted.

## 2. Results

| Check | `main` after the merge | WP3 (pull request 450) | WP4 (pull request 451) |
|---|---|---|---|
| API CI | **2.3 min**: accepted the identical content's result, repeated no test | passed, 33.7 min | passed, 33.5 min |
| Mobile CI | contracts not repeated; Android and iPhone build and start passed | contracts passed; builds not needed | contracts passed; builds not needed |
| iPhone live-call gate | **passed, every case** | **FAIL: `ITG-T9` and `UT-1`**; `ITG-01` to `ITG-09` passed | not needed |
| iPhone Map gate | **not a full pass**: section 4 | not needed | not needed |

No step was lost and no shared step changed its result, in WP3 or WP4, against WP2. No cycle was run to measure speed; the two times above come from the packages' own checks.

## 3. The live-call failure on WP3

- **`ITG-T9`:** the machine was overloaded (load 161 at the end). The app's first read of its capabilities did not finish in time in that call, so the server recorded, as designed, that the action was not prepared. The same case passed on `main` an hour earlier, where the read finished.
- **`UT-1`:** the test tool did not finish its tap within 120 s.
- WP3 changes neither the app nor any case of this gate; it only adds the plan that decides whether the gate runs. It is recorded as a FAIL, not a pass, and was not repeated. `CI-12` stays open.
- That plan decided RUN here, as it must on a first head. **Keeping an earlier result was proven by its contract only, not yet on a real second push.**

## 4. The Map gate on `main` (run 52645834439)

It started by itself on the merge, because this gate never reuses evidence on `main`. It was not started by hand, and was not cancelled or repeated.

| Cell | Passed | Not passed |
|---|---|---|
| iPhone 17 Arabic | 27, **including the five cases that were open** | `S-TAP`, `S-EXPANDED`, `S-SOURCES`, `S-CONV-ENTRY`: NOT TESTED, the Shared World did not open again |
| iPhone 17 English | 30 | one **FAIL**: in the native search test, the Public World did not open. The cause is not established; every case of this cell passed on the same content in run 52610201093 |
| iPhone SE and 16e English | 30 | `X-PAN-ZOOMED`: NOT TESTED, as before |

Across the two runs on the same content every case passed at least once, except `X-PAN-ZOOMED`. That is not one clean run, so `CI-04` stays a release blocker.

## 5. Acceptance criteria

| No. | Criterion | State |
|---|---|---|
| 1 | An identical merge is not repeated | **met** on a real merge |
| 2 | Any difference brings the full cycle back | met by contract: 18 planted differences refused |
| 3 | One full real API CI run in the new structure | met: 36.5 min; later ordinary runs 35.5, 33.7 and 33.5 |
| 4 | Every earlier proof still runs | met |
| 5 | Five planted faults caught | met locally, one suite each |
| 6 | A proof that leaves data behind fails | met |
| 7 | An environment failure is shown and blocks | met by contract, and seen on the missing iPhone machine |
| 8 | Both iPhone gates pass on the final version | live call passed on `main`; **Map NOT MET** |

## 6. What remains

1. Merge of WP3 and WP4, each on its own. The content each merge gives `main` is exactly what was tested. Each can be reverted alone. Merging WP3 starts the live-call gate on `main` by itself.
2. [WP5](ANDEEL_R2_WP5_PROPOSAL_v1.md): two separate decisions, the protection of `main` and the removal of eight finished workflows. Nothing is applied.
3. The Product Owner's review of this report, and the decision on criterion 8: `CI-04` continues with R3 and R4.
4. Release blockers kept open: `CI-04`, `VOICE-24`, `INTEL-55`.
