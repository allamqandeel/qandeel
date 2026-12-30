# ANDEEL — R2 Closure Report, v1 (2026-12-30)

**Status:** accepted by the Product Owner on 2026-12-30. The final state, after WP5 was merged and `main` protected, is in the [closure record](ANDEEL_R2_CLOSURE_RECORD_v1.md).
**Decision followed:** [2026-12-30, final integration and WP5](ANDEEL_R2_FINAL_INTEGRATION_WP5_PO_DECISION_2026-12-30.md). **Cost:** USD 0.00. No product code or migration changed.

## 1. What was merged

| Package | Pull request | Tested head | On `main` | Same content |
|---|---|---|---|---|
| WP1 + WP2 | 449 | `62369e61` | `af4412b0` | yes, tree `f2f0a05b` |
| WP3 | 450 | `b94523e4` | `18eab092` | yes, tree `6146ec96` |
| WP4 | 451 | `17c3560b` | `5f8a8f19` | yes, tree `5ad913e5` |

WP4 was first pointed at `main`, after WP3. Each of the two can be reverted alone; both reverts were tried on `main` and apply cleanly.
After each merge, API CI and Mobile CI on `main` accepted the identical content and repeated no test.

**One red run after the merges:** the live-call gate that WP3 started on `main` by itself (run 52660720755) is ENVIRONMENT FAILED. GitHub gave it no iPhone machine and not one step ran. It proves nothing either way and was not started again. The last real result of that gate on `main` is the pass on `af4412b0`.

## 2. The gain

| | Before | Now |
|---|---|---|
| API CI, a full run | 111.7 min | 36.5, 35.5, 33.7 and 33.5 min |
| `main` after an identical merge | the whole cycle again | about 2 min |
| A red result | one word, "failure" | PASSED, PRODUCT FAILED, ENVIRONMENT FAILED or NOT TESTED |

## 3. WP5

**`merge-gate`.** One result for a pull request, read from the gates its change needs, on its exact last commit. Everything but PASSED blocks, the iPhone gates included. There is no general exception: the Product Owner's exception is for one pull request, one commit, one gate, one result and named cases, and the real result stays in sight.

Before any setting, it was tried on finished pull requests and runs:

| Tried on | Answer |
|---|---|
| 446, 451 | PASSED |
| 449 | BLOCKED: the live-call gate never started there, and the Map plan was made for another base branch |
| 450 | BLOCKED: `ITG-T9` PRODUCT FAILED; `UT-1` to `UT-3` shown apart, as that gate reports them |
| World gate, run 52645834439 | PRODUCT FAILED |
| World gate, run 52610201093 | NOT TESTED |

Merges 449 and 450 were made on the Product Owner's written exceptions. With `merge-gate` required, such a merge needs the exception written on the pull request.

**Eight one-time workflows** were removed. Nothing current depends on them. [Evidence record](ANDEEL_R2_EVIDENCE_ARCHIVE_RECORD_v1.md): 16 of 35 runs kept whole; the logs and files of the other 19 were already gone from GitHub and are not claimed.

**Protection of `main`:** [proposed settings](ANDEEL_R2_MAIN_PROTECTION_SETTINGS_PROPOSAL_v1.md). Not applied.

## 4. Acceptance criteria

| No. | Criterion | State |
|---|---|---|
| 1 | An identical merge is not repeated | met, on three real merges (API CI and Mobile CI) |
| 2 | Any difference brings the full cycle back | met by contract |
| 3 | One full real API CI run in the new structure | met |
| 4 | Every earlier proof still runs | met |
| 5 | Five planted faults caught | met locally |
| 6 | A proof that leaves data behind fails | met |
| 7 | An environment failure is shown and blocks | met |
| 8 | Both iPhone gates pass on the final version | **NOT MET**: the live call passed on `main`; the Map did not |

## 5. What stays open

| Item | What | Where |
|---|---|---|
| `CI-04` | One clean pass of the Map gate. **Release blocker** | R2 now; proposed for R3 when R2 closes |
| `VOICE-24` | The first live understanding freezes the app in a call. **Release blocker** | R3 |
| `INTEL-55` | A late correction does not show on the live map. **Release blocker** | R3 |
| `CI-12` | The evidence for `ITG-T9` and the touch checks. **Release blocker** | R2 now; proposed for R3 when R2 closes |
| `NAV-07` (new) | On iPhone, a tap on a World tab left the app in the Personal conversation: Public World FAIL, four Shared World cases NOT TESTED. Cause not established | R3 |
| Reuse of the live-call result | Proven by contract, not yet on a real second push | to be read in the next ordinary work, no run of its own |
| `CI-18` | Closes on the first green weekly check of the Expo versions | no work, one reading |
| `CI-02` | Corrected; one small carried item remains (`CI-10`, cleaning interrupted check folders) | low priority |
| `CI-03` | Android start check: 25 of 25 recent runs passed | proposed for closing |
| `CI-19` | Closes when the settings of `main` are applied | the Product Owner's decision |

`CI-05` and `CI-08` are closed. R3 and R4 were not started.
