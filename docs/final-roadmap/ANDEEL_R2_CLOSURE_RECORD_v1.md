# ANDEEL — R2 Closure Record, v1 (2026-12-30)

**Status:** **ENGINEERING CLOSED — DELIVERED, INTEGRATED & MEASURED**, by the [Product Owner's decision](ANDEEL_R2_FINAL_MERGE_PROTECTION_CLOSURE_PO_DECISION_2026-12-30.md).
This is not full acceptance of every test: criterion 8 is **NOT MET** and the release blockers below stay. **Cost:** USD 0.00. No product code or migration changed.
Results and measurements: [closure report](ANDEEL_R2_CLOSURE_REPORT_v1.md).

## 1. The last merge

Pull request 452 (WP5) was merged at its tested head `75d71698` as `52e2404e`. The Git tree is `977c35b6` for the tested head, for the merge
prepared before it, and for `main` after it: the same content. On that head API CI, Mobile CI and `merge-gate` passed; no iPhone gate was needed.

## 2. What R2 leaves

- A full API CI run takes about 34 minutes instead of 112, and an identical merge is not tested twice.
- A red result says what it is: PRODUCT FAILED, ENVIRONMENT FAILED or NOT TESTED. None is counted as a pass.
- `main` accepts a pull request only when `merge-gate` is green on its last commit.

## 3. The protection of `main`, read back from GitHub

Ruleset 21528685, changed on 2026-12-30 and read again after the change, both by itself and as the rules in force on `main`:

| Rule | State |
|---|---|
| Deletion refused, forced push refused, pull request needed | as before, field by field |
| Nobody can bypass; active on the default branch | as before |
| Required check `merge-gate`, from GitHub Actions only (15368) | **added, in force** |

No run was started to prove it again. A merge refused by GitHub, and the reuse of a live-call result, are still to be **seen in ordinary work**.

## 4. Known limits

1. **One account.** The Product Owner and the agents use the same GitHub account. GitHub cannot tell who wrote an exception, and that account can also change the rules. What protects here is the rule that an agent does neither without the Product Owner's approval.
2. **The gate can be changed by a pull request**, and it would then judge itself by the changed code. Its contract refuses the known weakenings and the change is visible; it is not impossible.
3. **A branch behind `main` can still be merged on GitHub.** The rule is to bring it up to date and test first (Current State §4); GitHub does not enforce it.

Any future change of the gate or of the protection needs its own approval.

## 5. Where each item went

| Item | State | Owner |
|---|---|---|
| `CI-04`, the Map gate | open, **release blocker**; criterion 8 continues here | R3 |
| `CI-12`, live-call evidence | open, **release blocker** | R3 |
| `VOICE-24`, `INTEL-55` | open, **release blockers**, unchanged | R3 |
| `NAV-07`, World tabs on iPhone | open; the cause is not assumed | R3 |
| `CI-18`, Expo versions | open; closes on the first green weekly check | E1 |
| `CI-10`, interrupted check copies | open on its own | E1 |
| `CI-02`, `CI-03`, `CI-05`, `CI-08`, `CI-19` | closed | — |

All branches, the evidence and the local archive are kept. R3 and R4 have not started; each needs its own authorization.
