# ANDEEL — Protection Settings for `main`, v1 (2026-12-30)

**Status:** APPROVED and applied on 2026-12-30; read back from GitHub in the [closure record](ANDEEL_R2_CLOSURE_RECORD_v1.md) §3.
**Where:** ruleset 21528685, "QANDEEL Main Protection". Everything in it today stays.

| Setting | Today | Proposed |
|---|---|---|
| Deleting `main` | refused | the same |
| Forced push | refused | the same |
| Changes only through a pull request | yes | the same |
| Who can bypass the rules | nobody | the same |
| **Required check** | none | **`merge-gate`, accepted only from GitHub Actions** |
| Branch must hold the newest `main` before merging | no | no: a merge whose content was not tested as it is runs the full cycle on `main` anyway |

The one rule to add:

```json
{ "type": "required_status_checks",
  "parameters": { "strict_required_status_checks_policy": false, "do_not_enforce_on_create": false,
    "required_status_checks": [{ "context": "merge-gate", "integration_id": 15368 }] } }
```

## What it does after that

- A pull request can be merged only when `merge-gate` is green on its last commit.
- Each gate is shown as PASSED, PRODUCT FAILED, ENVIRONMENT FAILED or NOT TESTED. Everything but PASSED blocks. A gate the change does not reach is shown as NOT NEEDED or NOT RUN BY ITS PLAN, and is not called a pass.
- **The two iPhone gates block like the others.** The first proposal would have let them through until `VOICE-24` and `CI-04` close. The Product Owner's rule of 2026-12-30 refuses any general exception, so that part was dropped.
- **An exception** is the Product Owner's, for one pull request, one commit, one gate, one result and named cases. It is a comment on the pull request in a fixed form (written at the top of `scripts/validation/merge-gate.mjs`) that says where the decision is recorded. Then only this check is run again. A new commit voids it.

## What to know before approving

- R3 touches the live call and the Map, so its pull requests will need an exception each time an open case stays red.
- GitHub knows the agents and the Product Owner as one account. The check can prove that the owner's account wrote an exception, not who typed it. An agent writes one only after the Product Owner's decision for that pull request.
- A pull request could change the check itself. Its contract refuses the known ways to weaken it, and such a change is visible in the pull request.
- A gate can need two hours or more on a day with few iPhone machines; the check waits up to 5.5 hours, then reports NOT TESTED.

**To undo:** remove the one added rule. Nothing else depends on it.
