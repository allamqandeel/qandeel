# ANDEEL — R2 WP3 and WP4 Record, and WP5 Proposal, v1 (2026-12-29)

**Status:** implemented locally on `ci/r2-wp3-impact` and `ci/r2-wp4-upkeep`, on top of WP2. Not accepted until CI proves them.
**Contract:** [R2](ANDEEL_R2_CI_ENGINEERING_EFFICIENCY_EXECUTION_CONTRACT_v1.md). **Cost:** USD 0.00. No product code or migration changed.

## 1. WP3 — Tests by impact

The API gate, the mobile gate, the phone builds and the iPhone Map gate already had a plan. The iPhone live-call gate had none: every push to a
pull request ran it again. It now has one (`scripts/ios-targeted-gate/plan-gate.mjs`).

- It keeps an earlier result only when an earlier head of the **same pull request** passed this gate, that head already held the current base, and
  every file changed since is of a kind that cannot reach the gate: a document, a root contract, a unit test, or another workflow.
- Everything else runs it: a push to `main`, a manual run, a moved base, an unknown file, an unreadable answer, or an error in the plan.
- The summary names the run it rests on, and each changed file with the reason. It says that the gate did not run.
- This is the idea of closed pull request 412, on current code.

## 2. WP4 — Upkeep

| Item | Done |
|---|---|
| `CI-02` | Cause found and reproduced: `npm run --silent` passes its log level down to `npm explain` inside Expo Doctor, which then fails. A closed network is not the cause: with the network closed the contract passes 6 of 6. The contract now sets the level itself |
| `CI-08` | A new CI step type-checks the operator scripts. 20 scripts are marked RETIRED on their first line and left out: 19 need product modules or types that no longer exist, and one already refuses to run. A test refuses an unchecked script without that mark |
| `CI-18` | The weekly Expo check prints every difference and fails only on a new one. 12 known patch differences are accepted until 2027-03-01, owner R3. Run against the live service: 12 differences, no new one |
| `CI-03` | The Android start check passed in each of the 25 completed runs found among the last 60 Mobile CI runs. The disk cause was corrected in pull request 371. The older launch stop did not return, and its cause was never proven. Proposed: close at R2's closure |

## 3. Finished one-time workflows

Listed only. **Nothing was deleted; removal needs the Product Owner's approval.** They run only on old branches or by hand, so they cost nothing now.

| Workflow | Last green run | Proposal |
|---|---|---|
| `vport-01-visual-proof` | 36819624480 | remove; no test depends on it |
| `vport-02-visual-proof` | 37186763534 | remove; no test depends on it |
| `w1a-01-visual-proof` | 36429013577 | remove; no test depends on it |
| `w1b-01-visual-proof` | 36467180734 | remove; no test depends on it. No record in `docs/` names it |
| `w2-01-visual-proof` | 36531133183 | remove together with the line of the contract that names it |
| `w2-02-native-launch-proof` | 36561528430 | the same |
| `s5-proof` | 37469680289 | the same |
| `s8b-03-ios-proof` | 41272144181 | the same |
| `s4-proof`, `a3-proof` | 37417179629; none for `a3-proof` | keep: the change planner and artifact reuse name them |
| `cosmos-ios-d3-validation` | 44623629072 | keep: the Map gate's tools name it |
| `qan-inf-04-artifact-reuse-demonstration`, `t12-phase-m-cloud-validation` | 34695057822; 34581160262 | keep: contracts still read them |

GitHub deletes a run's files after a time, so a green run number is not proof that its pictures still exist. Before a removal, check that the pictures
worth keeping are in the repository.

## 4. Planted faults (criterion 5)

Each was planted in place, run against the suite that owns the area, and put back. None was committed.

| Area | Fault | Result |
|---|---|---|
| API | a word-stem rule that stops working | caught |
| Database | a private correction function granted to signed-in users | caught |
| Mobile | the chosen appearance and the system one swapped | caught |
| Map | a level drawn only when more than half visible | caught |
| Call | the mute button reversed | caught |

These ran locally, one suite each. They do not show a whole CI cycle turning red.

## 5. WP5 — Proposal for the protection of `main`

**Not applied. It changes a repository setting and needs its own approval.**

Today the rule on `main` refuses deletion and forced pushes and asks for a pull request. It requires no check, so a red pull request can be merged.

**Proposed:** require one check, `merge-gate`, that always runs and reads the plan and the result of every gate. GitHub leaves a required check waiting for
ever when a path filter keeps its workflow from starting, and our gates have such filters. So the gates themselves must not be required directly.

- It is green only when every gate that the change needs passed, or was kept or skipped with a named reason.
- A product failure, an environment failure and a missing result all block.
- No one bypasses it silently. An exception is the Product Owner's recorded decision for one pull request.

**When:** after WP1 to WP3 are merged and have been stable for a period the Product Owner accepts. While `ITG-03` (`VOICE-24`) is open, the live-call gate stays red
whenever it runs, so R3's correction should come first, or that gate should join later.
