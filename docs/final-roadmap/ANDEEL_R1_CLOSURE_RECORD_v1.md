# ANDEEL — R1 closure record v1

**Task:** R1 — Project Control Reset. **Status:** CLOSED and MERGED on 2026-12-29 with the Product Owner's approval: pull request 446, head
`ba0c6cb9`, merge `c56b70f8`. Both have the same tree, `d4c5825f`, so what was tested is what was merged. API CI (run 52565122635) and the mobile
contract gate passed. Phone builds and the Map gate were out of the change's scope: **not run, and not passes**. **Branch:** `docs/r1-project-control-reset`, from `main` at `491785e4`.
**Changed:** documents and their tests only. No product code, migration, workflow or paid call.

## 1. What R1 delivered

- Five governing documents rewritten with one role each. The earlier versions are kept byte for byte in the
  [archive](../archive/2026-12-reconciliation/README.md).
- Every obligation has one owner in the Roadmap or a written reason for closing. A contract test refuses a lost item, a closed owner, a
  wrong count, a broken link or a capability missing from the release matrix.
- The Future Improvements log holds real improvements only, with future extensions in a separate section.

## 2. The Product Owner's decisions and where they were applied

| Decision | Applied |
|---|---|
| D-01 | nine improvements moved to log numbers 023 to 031, each with its kept condition; `OPEN-19` and `IP-01` closed (Backlog §6.2) |
| D-02, D-05 | exact-time reminder `NOTIF-03` and stopping a reply `CONV-01`, both R3 |
| D-03, D-04 | Shared timeline `CW-07` and telling members' words from ANDEEL's analysis `CW-05`, both R8a; how the map shows it is decided in the Vision Review |
| D-06 | maintenance, unavailable and forced-update messages: `OPS-01`, R11 with R6 |
| D-07 | calls between people: a future extension in the log; legal examination `LEGAL-03`, R5 |
| D-08 to D-11 | one voice (Gemini Cruz), no goal screen, no Public browsing without an account, no return screen; continuity over time judged in `INTEL-32` |
| D-12 | seven pull requests and one issue closed (§3) |
| D-13 | `HONOR-CORR-01` retired (§4) |
| D-14 | [R2 contract](ANDEEL_R2_CI_ENGINEERING_EFFICIENCY_EXECUTION_CONTRACT_v1.md) approved, with ten added controls |
| Intelligence and phone experience | R4 on hold until re-scoped; no paid evaluation |
| Map vision | a decision point before R3, with its [reference](ANDEEL_KNOWLEDGE_WORLD_VISION_REVIEW_REFERENCE_v1.md); R3 on hold until then |
| [Five core capabilities](ANDEEL_FIVE_CORE_CAPABILITIES_PO_DECISION_2026-12-29.md) | Project Map, Roadmap §1 and §8, R4, R8a to R8c and R12 |
| [Final design review](ANDEEL_FINAL_DESIGN_REVIEW_PO_DECISION_2026-12-29.md) | `DESIGN-01`, R11, blocks launch; a condition of R12 |

**Gaps in proof found while adding the five capabilities.** Functions, privacy and publishing had owners, but nobody owned the proof that
three capabilities work: Shared social understanding, the whole Public experience, and the quality of matching. They are now `SHARED-02`,
`PUB-EXP-01` and `MATCH-09`, inside R8a, R8b and R8c. ANDEEL's part in an introduction (`MATCH-08`) now blocks launch.

## 3. Closed pull requests and issue

Each was checked for unique work first and carries its reason on GitHub. All branches remain.

| Closed | Reason and replacement |
|---|---|
| 387 | a measurement workflow, never for merge; its evidence is recorded, and on-device export replaced its purpose |
| 391, 392, 393 | the former map renderer, replaced by COSMOS. Their approved-art archive, visual record and prepared-store code exist only on those branches |
| 410 | its two documents are already on `main`; the obligation became `INTEL-06` |
| 411 | status notes, replaced by the R2 contract |
| 412 | its impact check is mostly on `main`; the one remaining idea moved to R2, WP3 |
| Issue 243 | the I-04 handoff channel, cancelled there on 2026-09-15 |

Pull request 406 stays open until R2 absorbs it (`CI-04`).

## 4. What `HONOR-CORR-01` left

| Obligation | Now |
|---|---|
| Earlier unanswered words taken as the present intent (O-2) | the reply now receives them labelled as earlier context; judged in `INTEL-07`, R4 |
| Topics lost or invented (H-3) | `INTEL-07`, R4 |
| Speech capacity (H-TTS) | `CAP-01`, R10. The spoken recovery lines for calls are installed |
| Call checks V-5, V-6, V-8 | `INTEL-32`, R4; the long frame of V-8 also in `VOICE-24` |

## 5. Checks

| Check | Result |
|---|---|
| Governance registers contract, with 19 planted defects | 34 of 34 passed |
| Task closure governance contract | 59 of 59 passed |
| Repository forward-safety gate | 35 of 35 passed |
| Shared visual, Public field and change-aware validation contracts | 45 of 45 passed |
| Identity and brand contracts | 111 of 111 passed |
| iPhone gate contracts that read these documents | 17 of 17 passed |
| Replay distribution closure contract | 15 of 15 passed |
| Word log | opened and rendered in Word, 28 pages, read by eye |

## 6. Exceptions and open points

- `main` is not fully green: Mobile CI, the iPhone live-call gate and the iPhone World gate did not pass on `491785e4` (Current State §4). R1
  neither caused nor hides this. `main` has no required checks.
- CI has not run on this branch, because nothing was pushed.
- No old test result was changed, and nothing NOT MET became passed.
