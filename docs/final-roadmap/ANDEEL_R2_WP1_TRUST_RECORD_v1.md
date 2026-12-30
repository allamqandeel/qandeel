# ANDEEL — R2 WP1: Trust — Record

**Status:** implemented locally on `ci/r2-wp1-trust`; not pushed; no CI run. The Product Owner accepted it on 2026-12-29 as engineering progress, not as final acceptance, which waits for proof in CI · **Date:** 2026-12-29 · **Cost:** USD 0.00

Contract: [R2](ANDEEL_R2_CI_ENGINEERING_EFFICIENCY_EXECUTION_CONTRACT_v1.md), section 3, WP1. No product code, migration, hosted change or paid call.

## 1. What changed

| # | Item | Change |
|---|---|---|
| 1 | Proof cleanup (`CI-05`) | The five live-call proofs share `apps/api/scripts/support/proof-teardown.ts`. It takes its tables from the database, follows the foreign keys, and compares every table's row count with the count before the proof |
| 2 | Three results | `scripts/validation/ci-verdict.mjs` reads a finished run: PASSED, PRODUCT FAILED or ENVIRONMENT FAILED. An environment failure is NOT TESTED. Doubt is a product failure |
| 3 | Misleading step | The step named after HIM is now its six real parts, in the same order. All six checks still run |
| 4 | iPhone call gate (`CI-12`) | Reads both languages; waits up to 30 s for the call's sound channel; keeps the hold when a connection is replaced; `UT-3` expects what the app draws. The one tap during a call is repeated once, only when the simulator's own log proves that it dropped the tap, and is then recorded PASS AFTER RECOVERY |
| 5 | Map gate evidence (`CI-04`) | Pull request 406 brought to current code. Its own test caught one newer list of cases that it did not cover; that is corrected too |
| 6 | Known failures | `scripts/validation/known-main-failures.json`: five entries, each with an owner and what removes it |

## 2. What was proven

| Proof | Result |
|---|---|
| Cleanup on a real database with all 324 migrations, with a planted leak | six of six; the leak is named |
| The five live-call proofs with the new cleanup | passed; every table as before. The analysis proof ran its reliability part only; its measured part runs in CI |
| A leftover nobody knew of | the closure proof left the one-way mark of a deleted synthetic account; found by the new check, then removed |
| Three-result reader on the three real runs of `491785e4` | two are environment failures, one is the app defect |
| Dropped-tap detector on 10 real simulator logs | names exactly the four in which the tap was dropped |

## 3. What is not proven

- No iPhone run has used the corrected gates. That needs a push, which is not authorized.
- API CI has not run on this branch.
- `ITG-03` is unchanged and still fails until R3 corrects the app (`QAN-BL-VOICE-24`).
- Corrected on 2026-12-29, before any push: the new cleanup proof imported `pg` in a way that has no types here, so its real command stopped with a
  type error. It now names the module as the other proofs do, and passes 6 of 6 through that command.
- `ITG-07` is unchanged. The Product Owner decided that a late correction must show live, so a failure there is an app defect: `QAN-BL-INTEL-55`, R3.

## 4. Undo

Reverting the package's commit restores the former state. It changes no data and no setting.
