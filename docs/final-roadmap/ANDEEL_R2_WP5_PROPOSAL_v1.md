# ANDEEL — R2 WP5 Proposal, v1 (2026-12-30)

**Status:** APPROVED by the Product Owner with conditions ([decision](ANDEEL_R2_FINAL_INTEGRATION_WP5_PO_DECISION_2026-12-30.md)); carried out in [the closure report](ANDEEL_R2_CLOSURE_REPORT_v1.md). One part was dropped: letting the iPhone gates through in general. The settings of `main` still wait for approval. It holds **two separate decisions** for the Product Owner; either can be approved without the other.
**Cost:** USD 0.00. No product code or migration changes.

## Decision A — Protection of `main`

**Today:** the rule on `main` refuses deletion and forced pushes and asks for a pull request. It requires no check, so a red pull request can be merged.

**Proposed:** require one check, `merge-gate`, on every pull request to `main`.

- It always starts, reads what the change needs, waits for those gates, and reports one result.
- It is green only when every needed gate passed, or was kept or skipped with a named reason.
- A product failure, an environment failure (no machine) and a missing result all block, each under its own name.
- The gates are not required directly: GitHub waits for ever for a required check whose workflow a path filter never started.
- The existing refusals (deletion, forced push, pull request) stay.

**Two choices inside it:**

| Choice | Recommended | Why |
|---|---|---|
| Who may pass a red check | The Product Owner, by a recorded decision for one pull request | Without any exception, a day with no iPhone machine on GitHub stops all work |
| The iPhone live-call and Map gates | Shown in the check, but not blocking until `VOICE-24` and `CI-04` close; then blocking | Both are open release blockers today. Blocking now would stop every change that touches them, R3's correction included |

**Order:** build and test `merge-gate` in its own pull request, watch it report on real pull requests, and only then make it required. The setting can be turned off again in one step.

## Decision B — Removal of eight finished one-time workflows

They run only on old branches, or by hand. They cost nothing now; removing them leaves a shorter, clearer list.

| No. | Workflow | Last green run | Also to change |
|---|---|---|---|
| 1 | `vport-01-visual-proof` | 36819624480 | nothing |
| 2 | `vport-02-visual-proof` | 37186763534 | nothing |
| 3 | `w1a-01-visual-proof` | 36429013577 | nothing |
| 4 | `w1b-01-visual-proof` | 36467180734 | nothing |
| 5 | `w2-01-visual-proof` | 36531133183 | one line of `w2-01-final-account-access-contract` |
| 6 | `w2-02-native-launch-proof` | 36561528430 | one line of `w2-02-production-launch-identity-contract` |
| 7 | `s5-proof` | 37469680289 | its mention in `scripts/validation/proof-suites.mjs` |
| 8 | `s8b-03-ios-proof` | 41272144181 | one line of `s8b-03-personal-voice-notes-contract` |

- Only the workflow files go. Branches, proof scripts, approved assets, past runs and their files stay. Git history keeps the removed files.
- On 2026-12-30 GitHub still held the saved files of 1, 2, 7 and 8, and none for 3, 4, 5 and 6. **Before removing 1, 2, 7 and 8, their saved files are copied to a folder the Product Owner names**, because GitHub deletes them after a time.
- Kept, because current tools or contracts still read them: `s4-proof`, `a3-proof`, `cosmos-ios-d3-validation`, `qan-inf-04-artifact-reuse-demonstration`, `t12-phase-m-cloud-validation`.
