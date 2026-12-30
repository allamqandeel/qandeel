# ANDEEL — R2 WP2: No Repeated Work, Record v1 (2026-12-29)

**Status:** merged with WP1 through pull request 449 as `af4412b0` (2026-12-30). The merge was the first accepted identical one: API CI on `main` took 2.3 min and repeated no test. API CI passed on it in the new structure ([report](ANDEEL_R2_PROGRESS_AND_COMPARISON_REPORT_v1.md)).
**Contract:** [R2](ANDEEL_R2_CI_ENGINEERING_EFFICIENCY_EXECUTION_CONTRACT_v1.md) WP2. **Cost:** USD 0.00. No product code or migration changed.

## 1. API CI is five jobs side by side

It was one job of steps in a row: 111 minutes on `main`, 122 on pull request 445.

| Job | Holds | Expected, from the measured steps |
|---|---|---|
| `verify-api-contracts` | static contracts | about 13 min |
| `verify-api-preflight` | unit suites, types, build | about 23 min |
| `verify-api` | database verifiers, one database, same order | about 27 min |
| `prove-live-call-and-media` | live-call proofs with the verifiers between them, Replay media | about 25 min |
| `prove-api-wire` | object storage, first audio, four PostgREST versions | about 35 min |

**These are estimates, not results.** The longest job decides the wait, so about 36 minutes is expected against the target of 45. Machine time
rises a little, because each database job installs and migrates its own database.

Whole steps were moved; none was rewritten or dropped. A test holds the list of every step from before the split. The gate is green only
when all five jobs are.

## 2. An unchanged merge is not tested twice

`main` accepts its pull request's result only when all of these hold: the same Git tree, the same Node, npm and runner image, the
same rules, a run that was green as a whole in its latest attempt, tested on that exact content, and no older than 14 days. A short
health check then runs on the merged commit. Anything else, or any doubt, runs the full cycle.

- It covers API CI and the mobile contract gate. **Phone builds are not covered:** the tools of their Mac cannot be compared beforehand.
- It needs no new GitHub permission.
- A runner image that GitHub updated between the pull request and the merge brings the full cycle back. This is intended.

## 3. What was not done

One PostgREST version on ordinary pull requests. The contract counted 33 minutes for the repetition; measured inside the step, it is about 9. With
the jobs side by side, dropping three versions would save no waiting and would weaken the check.

## 4. Checked locally

| Check | Result |
|---|---|
| Every step from before the split is present, planted loss included | pass |
| Database verifiers in the new order, on a database none of the moved proofs touched | 304 of 309 passed. **The other 5 need a Redis server, which this machine does not run: NOT TESTED** |
| Live-call sequence on its own fresh database | passed, except CP3, which was not run here; CP2 ran in its single-call mode |
| Merge evidence: one identical case accepted, 18 planted differences refused | pass |
| Root contracts | 2051 of 2051 |
| Forward safety | 35 of 35. A first run failed 10 because it was started with npm's silent option, which CI does not use |

## 5. Not proven yet

- No CI run of the new structure. GitHub must accept the file, and the real times must be measured on three runs.
- The storage, first-audio and PostgREST proofs, and the Replay media proofs, were not run locally in their new jobs.
- The first accepted merge can only be seen on a real merge after this lands. The merge that brings WP2 itself is the first candidate.
- **Comparing with the old structure:** WP1 is pushed first and runs the old single job; WP2 follows and runs the new one. The two lists of
  results are compared before WP2 is proposed for merging, so nothing runs twice for the comparison alone.
