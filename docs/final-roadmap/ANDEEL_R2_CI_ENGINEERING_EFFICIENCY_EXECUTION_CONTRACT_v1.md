# ANDEEL — R2: CI & Engineering Efficiency, Execution Contract v1

**Status:** ENGINEERING CLOSED on 2026-12-30 ([closure record](ANDEEL_R2_CLOSURE_RECORD_v1.md)). APPROVED by the Product Owner on 2026-12-29, with the added controls of §5.1. Execution authorized; pushing, merging and
repository settings each still need approval (§7).
**Authority:** the [Product Owner's decision of 2026-12-29](ANDEEL_FINAL_ROADMAP_PO_DECISIONS_2026-12-29.md) §9 approved the direction, and the
[R1 final approval](ANDEEL_R1_FINAL_APPROVAL_PO_DECISIONS_2026-12-29.md) §3 approved this contract. **Size:** medium. **Spending:** USD 0.00; no paid provider call.
**Backlog items:** `CI-02`, `CI-03`, `CI-04` (carries 01, 06), `CI-05`, `CI-08`, `CI-12` (carries 13, 15, 16), `CI-18`, `CI-19`.

---

## 1. Goal

Less waiting and fewer false failures, with evidence at least as strong as today. A real fault must still be caught.

## 2. What was measured (29 November to 29 December, 690 runs)

| Finding | Evidence |
|---|---|
| Merges repeat finished work | all 14 merges checked had content identical to their tested pull request, and repeated the full cycle |
| One long queue | API CI is one job of 454 steps; a successful run took 122 minutes. Corrected on 2026-12-29: of the 31 to 33 minutes first counted as four PostgREST versions, only about 9 are; the rest are storage and first-audio proofs |
| Many red runs | API CI failed in 58 of 88 pull-request runs; the iPhone Map gate in 46 of 90; the iPhone call gate in 48 of 85 |
| Environment counted as failure | 68 iPhone jobs in failed runs never received a machine |
| A misleading name | the step "HIM structured-measurement preflight" runs the whole API test suite and build; it failed 17 times and hid the real causes |
| Test data leaking between proofs | it stopped pull request 445 twice |
| No required checks | `main` accepts a merge while checks are red |

## 3. Work, in order

Each package lands on its own and can be undone on its own.

### WP1 — Trust: results mean what they say

1. One shared cleanup for database proofs that takes its tables from the database itself, with a check that nothing is left (`CI-05`).
2. Three results instead of two: **passed**, **product failed**, **environment failed**. An environment failure is never a pass: the
   case is recorded as NOT TESTED and still blocks what it blocked before.
3. The misleading step is renamed and split into its real parts.
4. The iPhone call gate gets one correction for its four known cases (`CI-12`), then one passing run.
   `ITG-03`, the newest failure on `main`, was diagnosed on 2026-12-29 from the evidence of five runs: when the first understanding
   reaches the map, the app stops sending the microphone for 0.8 to over 3 seconds, and past 3 seconds the server ends the connection.
   The overloaded test machine lengthens the stop. It is a product defect, `QAN-BL-VOICE-24` in R3. **The test is not changed**, and
   `ITG-03` stays a known failure until R3 corrects the app.
5. The Map gate keeps its evidence when a job is cancelled, using the idea of pull request 406 on current code (`CI-04`).
6. A short list of known failures on `main`, each with an owner and the step that removes it.

### WP2 — No repeated work

1. When a merge has **exactly the same content** as a pull request that passed, `main` accepts that evidence and runs a short health
   check. Same means the same source tree, lockfile, workflow files, tool versions and test settings. Any difference, an expired
   record or doubt runs the full cycle. A failed, cancelled or unrun check is never reused.
2. API CI is split into parallel jobs. Proofs that share a database stay together and keep their order.
3. ~~An ordinary pull request uses one PostgREST version.~~ **Not done, on purpose:** the four versions take about 9 minutes, not 33, and now
   run beside longer work, so dropping three would save no waiting. All four keep running on every pull request.

### WP3 — Tests by impact

1. The existing impact planner also covers the phone gates. It takes over the one idea of closed pull request 412 still missing on
   `main`: carrying forward a proven green gate result, failing closed.
2. Unknown impact, a shared dependency or a planner error runs everything.
3. The plan names each skipped check and why. Skipped is never written as passed.

### WP4 — Upkeep

1. Tests that no longer match the project are corrected. A test is removed only when its replacement is named.
2. Finished one-time workflows are listed for removal, with the evidence each one left. They stay in Git history.
3. Operator scripts still in use are type-checked, and retired ones are marked (`CI-08`).
4. The dependency check is reconciled, so it reports only new differences (`CI-18`). `CI-02` and `CI-03` are settled by their own rules.

### WP5 — Protection of `main`

After WP1 to WP3 have been stable for a period the Product Owner accepts, required checks are proposed. Turning them on changes a repository
setting and needs its own approval.

## 4. Real-phone evidence

The Product Owner accepted that a recorded real-device run may stand for an equivalent case. It counts only when:

- the case has the same steps and the same expected result as the automated one;
- the app is built from the exact commit under test;
- the recording, phone model, system version and result are kept, without private content;
- the record says that it covers one model, and names what it does not cover.

It may be used for the cases of `CI-04` and `CI-12`. It never replaces other screen sizes, languages or phones that a case requires.

## 5. Not allowed

- Weakening, deleting or skipping a check to save time or to turn a run green.
- Raising a time limit or adding a retry to hide a fault. A retry is allowed only for a proven environment failure, and it is recorded.
- Calling an unrun test passed.
- Changing product code.
- A new migration, a hosted change, or a paid service or machine.
- Cancelling a running cycle.

The full verification before a release stays. BG-10 and BG-11 stay in force.

### 5.1 Controls added by the Product Owner (2026-12-29)

1. The aim is less time and fewer resources with reliable tests, not green by any means.
2. About 45 minutes for API CI is a target, not a reason to weaken checks or to keep looping.
3. Evidence is reused only when every input, setting, environment and policy that affects its validity is identical.
4. Security warnings and known dependency problems are never hidden.
5. No protection is removed without a proven replacement that is equal or stronger.
6. A known environment failure that can be handled by itself is not a reason to repeat the full cycle.
7. A failure caused by the app is recorded in R3, never hidden by changing the test.
8. Each package can be reverted alone.
9. No product code, migration, production change or paid test. Approved cost: **USD 0.00**.
10. If the target is not met after repetition is removed and reliability repaired, the real result is reported with a recommendation. No
    further rounds are opened.

## 6. Accepted when

| No. | Criterion | Proof |
|---|---|---|
| 1 | A merge identical to its passed pull request does not repeat the full cycle | a real merge, with its record |
| 2 | One changed byte, one changed tool version, or a failed source run brings the full cycle back | three planted cases |
| 3 | API CI time on an ordinary pull request, against a target of about 45 minutes | one full real run in the new structure, reported as measured. The next two are measured in later tasks' ordinary runs and do not hold R2's closure (Product Owner's [amendment](ANDEEL_R2_ACCEPTANCE_CRITERION_3_AMENDMENT_PO_DECISION_2026-12-29.md), 2026-12-29) |
| 4 | Every proof that ran before still runs somewhere, or has a named replacement | a before-and-after list with no gap |
| 5 | Faults planted in the API, database, mobile app, Map and call flow are each caught | five planted faults, never merged |
| 6 | A proof that leaves data behind fails | one planted leak |
| 7 | An environment failure is shown as such and blocks as before | one planted case |
| 8 | Both iPhone gates pass once on the final version, or each missing case has equivalent real-phone evidence under §4. `ITG-03` and the cases after it are reported as they are until `VOICE-24` is corrected in R3 | the runs or recordings |

A criterion that is not met is reported as NOT MET.

## 7. Conduct

- One branch per package, small changes, full local chain before each first push, and few pushes.
- The first run of each new structure happens beside the old one, and their results are compared before the old one is removed.
- R2 may run beside R3 only if they do not change the same files. R2 alone edits the workflow files.
- **Needs approval each time:** pushing, opening a pull request, merging, repository settings, and deleting workflows.
- **Going back:** each package can be reverted alone. If reused evidence is ever wrong, reuse is switched off and every merge runs the
  full cycle until the cause is known.

## 8. At closure

One report: criteria with evidence, time before and after, what is still weak, and the eight backlog items closed or given to an open
step.
