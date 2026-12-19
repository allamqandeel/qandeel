# VALIDATION ECONOMY & EVIDENCE REUSE: analysis of VAL-01 and an improvement proposal (v1)

**Status:** DEFERRED by the PO (2026-12-19, "Return to the Original Scope": VAL-02 deferred, BG-11 suffices for now).
Nothing here is implemented, and no CI cycle was started for it (backlog BG-11). **Evidence:** PR #437, its second CI cycle on head `66280ce5` (19 December 2026), with the workflow files and
VAL-01 sources at that head.

## 1. What the narrow identity change cost

On head `66280ce5`, 7 workflows and 26 jobs ran. While the World gate was still running, about **328 runner-minutes**
had been measured. The largest jobs:

| Job | Minutes | Did the head's own change touch its inputs? |
|---|---|---|
| iOS Replay gate: iPhone 17 en / ar / small | 52 / 50 / 49+ | **No.** The head changed native verifiers, a World-gate XCUITest line, the live-call gate script, tests, docs and new tooling. It ran because the PR's *cumulative* diff had touched `apps/mobile/src/replay-*` copy two heads earlier, and that predecessor run was **green** |
| iOS World gate: iPhone 17 ar / en / small | 54+ / 17+ / 7+ (running) | Yes, one XCUITest line (E-1); FULL scope was chosen from the cumulative diff |
| iOS Targeted Gate: live call | 38 | Yes, the gate script's process name |
| verify-api | 27 | Contract tests only (no API source in this head) |
| Fast mobile contract gate | 12 | Yes (the native verifiers) |

The repository is public, so standard GitHub-hosted runner minutes are not billed. The cost is **wall-clock time,
macOS queue capacity and the PO's waiting time**. It is real all the same.

## 2. Why a narrow identity change fans out

1. **Cumulative trigger without carry-forward on the device workflows.** GitHub's `pull_request.paths` matches the
   PR's cumulative diff. VAL-01 corrects this with a *latest-update delta* and evidence carry-forward, but only for
   the three gates in API CI and Mobile CI (`API_HEAVY`, `MOBILE_CONTRACT`, `MOBILE_NATIVE_BINARY`). The other
   heavy workflows use bare path triggers: the iOS Replay gate, the iOS World gate (its impact plan reads
   `PR_BASE...PR_HEAD`, the cumulative diff), the iOS Targeted gate, the S8B-07 Replay export native tests and the
   S8B-06 native call tests. Once a PR touches any of their inputs, **every later push re-runs them**, even when the
   predecessor was green and the new push touches none of them.
2. **Identity is everywhere, but only as text.** A brand change edits string literals across almost every surface's
   copy module, plus `app.json`. Path rules cannot tell "a string literal changed" from "logic changed", so every
   surface's gate is selected. `app.json` and `apps/mobile/package.json` are shared binary inputs, so they correctly
   force native rebuilds.
3. **Full matrices for any RUN.** The World gate and the Replay gate run three cells (iPhone 17 en, iPhone 17 ar,
   small iPhone) whenever they run. The World gate has a narrower `COSMOS_CASES` scope, but only for the live-call
   surface.
4. **Known baseline failures carry no state.** UT-3, ITG-T9 (Targeted gate), the 0266 H4 hazard (API CI) and the
   intermittent Replay export STALL fail on main and on #436 too. Each new head reports them as fresh failures, and
   nothing records that they match the established baseline.

## 3. Proposed improvements (in order of value; each needs PO authorisation)

| # | Proposal | Effect on the #437 cycle above | Safety |
|---|---|---|---|
| **E-1** | **Extend VAL-01's latest-update delta and carry-forward to every heavy device workflow** (Replay gate, World gate, Targeted gate, the native export and call tests). Each workflow declares its inputs once, and the same planner decides RUN or CARRY_FORWARD from (a) the delta since the predecessor head, (b) a green predecessor run on the same base, and (c) an unchanged workflow and authority digest. The existing one-way rule is kept: any unknown means RUN | Replay gate carried forward (its predecessor was green and the delta had no input of it): **about 150 macOS minutes saved** | Uses VAL-01's existing tested law: a skip happens only when proven. A red or missing predecessor always runs |
| **E-2** | **World gate impact from the delta, not the cumulative diff.** Its own impact classifier stays as is; it is fed the same delta as E-1 | The World gate would still run (its XCUITest changed) | Same classifier, smaller input |
| **E-3** | **A copy-only change class.** A change whose diff hunks alter only string literals inside registered copy modules (checked by a token-level diff, not by path) is validated by: Jest and contract text and locale assertions (already exhaustive for copy); one Arabic + English text-rendering pass in **one** reference cell of each affected device gate; and the full matrix only when a text-length-sensitive layout assertion exists for that surface | A brand pass would run one cell per gate instead of three | Fails safe: any non-literal token in the hunk is not copy-only |
| **E-4** | **A baseline-failure register.** Known pre-existing failures are recorded with their backlog owner and failure signature (for example `QAN-BL-…` for UT-3 / ITG-T9). The evidence job reports *"BASELINE-RED, signature unchanged"* or *"NEW FAILURE"*. Nothing turns green, and the PR stays red where it is red | Removes the repeated investigation of UT-3, ITG-T9, 0266 H4 and the export STALL on every head | Never hides a failure. A changed signature is a new failure |
| **E-5** | **Selective reruns as the default procedure:** `gh run rerun <id> --failed` or a per-job rerun, never a whole-workflow rerun, after investigation | Smaller reruns | Procedure only |
| **E-6** | **Consolidated pushes** (now BG-11): local commits are batched until the correction set is complete. The plan and tooling commits of #437 would have been one push | One cycle instead of two | Procedure only |

**Estimated implementation:**
- E-1 and E-2 are a CI-tooling task. It extends `scripts/validation/*` and five workflow files, and its contract
  tests already exist as a pattern (`tests/val-01-change-aware-validation-contract.test.mjs`). It needs one
  validation CI cycle of its own.
- E-3 is a larger design.
- E-4 is small (a data file plus an evidence-job change).
- E-5 and E-6 are procedure only, effective now under BG-11.

## 4. Conditions that still justify broad validation (unchanged by this proposal)

- A change to a shared binary input: the lockfile, `app.json`, the plugins, native code or `packages/**`.
- Validation authority: workflows and `scripts/validation/**`.
- Any unknown path or unestablished delta.
- A red or missing predecessor.
- Manual dispatch.
- Release validation before a store submission.
