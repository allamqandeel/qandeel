# ANDEEL — R1 Merge Result, R2 Verification and Comparison, v1 (2026-12-29, results completed 2026-12-30)

**Cost:** USD 0.00. No product code or migration changed. **Nothing of R2 is merged.**

## 1. R1 on `main`

R1 is merged as `c56b70f8` (pull request 446), with the same content as its tested head.

| Cycle on `main` | Result |
|---|---|
| API CI, 52584407367 | passed: 439 of 439 steps, 114.8 min |
| Mobile CI, 52584407445 | contract gate passed; phone builds and start checks skipped as out of scope |
| iPhone Map gate, 52584407310 | cells skipped as not affected |
| iPhone live-call gate | not started: R1 touches none of its files |

**No new regression was found.** Skipped checks are not passes. The earlier failures on `491785e4` (no machine for the iOS build, `ITG-03`, the cancelled Map cells) were there
before R1, and this cycle did not run those checks again.

## 2. API CI before and after

Compared: the single job on `main` (52584407367) and the five jobs of WP2 (52594457337).

**Closest comparison:** WP1's single job (52591752461) ran the same checks as WP2: 447 of 447 steps in **111.7 min**, against 36.5 min. A second WP2 run, started by an ordinary
correction (52610213436), took **35.5 min**. Both WP2 runs lost no step and changed no result.

| | Before | After |
|---|---|---|
| Waiting time | 114.8 min | **36.5 min** |
| Longest job | 114.8 min | 35.5 min (storage and four PostgREST versions) |
| Sum of the jobs | 114.8 min | about 127 min |

- No step was lost. One name is gone on purpose: `Verify HIM structured-measurement preflight` became its six real steps in WP1.
- No step that both runs share ended differently.
- **The five Redis steps passed in CI:** publisher startup recovery, Redis Streams dispatch, A2 end-to-end, Full Intelligence end-to-end, Integrated Brain hardening v2.
- One full run is enough for R2 (Product Owner's [amendment](ANDEEL_R2_ACCEPTANCE_CRITERION_3_AMENDMENT_PO_DECISION_2026-12-29.md)). The next two are measured in later tasks' ordinary runs.

## 3. The two packages

| Check | WP1 (447, 448) | WP2 (449) |
|---|---|---|
| API CI | passed: 447 of 447 steps (52591752461) | passed twice |
| Mobile contracts, Android build and start check | passed | passed |
| iPhone build and start check | passed | first run had no machine; **passed** on the final head (52610213398) |
| iPhone live-call gate | **passed, every case**, `ITG-03` and `ITG-T9` included (52591200495) | not started |
| iPhone Map gate | not proven: see below | **not a full pass** (52610201093): see below |

- **`ITG-03` passed without its repeat, once.** The call was already on its second connection by `ITG-07`, so a reconnection probably still happened. `VOICE-24` and `INTEL-55` stay open and stay release blockers.
- **Map gate (52591200652):** the two iPhone 17 cells got no machine. The SE and 16e cell stopped on a fault of WP1's own test. All are NOT TESTED.
- **Map gate on WP2's final head (52610201093), started by hand:** no case failed. A NOT TESTED case is not a pass.

| Cell | Result | Not tested |
|---|---|---|
| iPhone 17 English | **passed**, every case | none |
| iPhone 17 Arabic | red | five Personal Analysis cases: the first launch used up the step's 150 s (27.5 s for one simulator permission, 30.6 s to start the app). The cell alone was started again: GitHub gave it no machine and cancelled it after 15 min, so it stays NOT TESTED. A second and last retry was started on 2026-12-30 |
| iPhone SE and 16e English | red | one case, the drag while zoomed in (`X-PAN-ZOOMED`), recorded repeatedly since Task 11 (2026-12-14) |

- **The SE case will not pass by repeating it.** The screenshots show the drag working: the beads move together by exactly 0, −44. Task 11 dimmed some beads below the size the measuring tool accepts, and the fixed depth rail covers
  two of the five. A stricter rule for dimmed beads (five needed) was tried locally, did not solve it and was withdrawn; accepting three would weaken the check. No product code reaches this from R2.

**Two mistakes in WP1, found by CI and corrected:** an unquoted step name made GitHub refuse the whole API CI file, which a new contract now prevents; and one test used a command macOS lacks. The second correction is
in pull request 449.

## 4. Acceptance criteria

| No. | Criterion | State |
|---|---|---|
| 1 | An identical merge is not repeated | NOT YET: needs a real merge after WP2 lands |
| 2 | Any difference brings the full cycle back | met by contract: 18 planted differences refused |
| 3 | One full real API CI run in the new structure (as amended), target about 45 min | **met**: 36.5 min, then 35.5 min |
| 4 | Every earlier proof still runs | met |
| 5 | Five planted faults caught | met locally, one suite each |
| 6 | A proof that leaves data behind fails | met |
| 7 | An environment failure is shown and blocks | the missing iPhone machine kept Mobile CI red; the planted case is held by WP1's contract |
| 8 | Both iPhone gates pass on the final version | live call passed on WP1's head; **Map NOT MET**: iPhone 17 English passed, the other two are described in section 3 |

## 5. What remains of R2

1. The Map gate's SE case: a recorded run on a real phone of that size (contract §4), or an exception by the Product Owner until the Map redesign.
2. WP3 and WP4 are complete locally ([record](ANDEEL_R2_WP3_WP4_RECORD_AND_WP5_PROPOSAL_v1.md)); they are not pushed.
3. The Product Owner's decisions: merging (pull request 449 holds WP1, its corrections and WP2), removing the finished workflows, and the protection of `main`.
