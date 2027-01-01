# ANDEEL — Current State

**As of 2026-12-30.** This file states what is true now and is rewritten in place, never appended to. The plan is in the
[Roadmap](QANDEEL_PRODUCT_ROADMAP.md), obligations in the [Backlog](docs/qandeel-canonical-backlog-v1.md), structure in the
[Project Map](QANDEEL_PROJECT_MAP.md), history in the task records and the
[archive](docs/archive/2026-12-reconciliation/README.md).

> **Identity (the Product Owner, 2026-12-19):** the product is **ANDEEL — أنديل** (formerly QANDEEL — قنديل). QANDEEL in older
> text means ANDEEL.

---

## 1. In short

- **ANDEEL is a large, working product in development. It is not hosted, not released and not cleared for real personal data.**
- `main` is `aa94f8a8` (pull request 455, 2026-12-31), or a later change of documents only. Its product code is that of `491785e4` (pull request 445) with R3 WP1 and WP4-A.
- Database migrations `0001` to `0328` are on `main`; `0329` to `0332` (R3 WP4-B), `0340` and `0341` (R3 WP5) and `0342` (R3 WP6) are not merged yet. At a deployment each goes before the server. **Next migration: `0343`.** None of the later ones is hosted.
- Personal is the most complete part. Shared, Public, Introductions, voice, calls and Replay are built to a large extent and stand
  behind closed gates. Plans, Credits, payment, reporting and blocking do not exist yet.
- **R1 and R2 are closed and merged** ([R2 record](docs/final-roadmap/ANDEEL_R2_CLOSURE_RECORD_v1.md)). **Current step:** the R3 scope is approved with
  amendments ([decision](docs/final-roadmap/ANDEEL_R3_SCOPE_APPROVAL_AND_WP0_AUTHORIZATION_PO_DECISION_2026-12-30.md)). Its diagnosis WP0 and [contract V2](docs/final-roadmap/ANDEEL_R3_EXECUTION_CONTRACT_v2.md) are approved ([decision](docs/final-roadmap/ANDEEL_R3_V2_APPROVAL_AND_WP1_AUTHORIZATION_PO_DECISION_2026-12-30.md)).
  WP1 (calls and the live map) is **accepted conditionally as engineering, not as the final experience of calls** ([decision](docs/final-roadmap/ANDEEL_R3_WP1_DEVICE_VALIDATION_PO_DECISION_2026-12-30.md), [closure and merge plan](docs/final-roadmap/ANDEEL_R3_WP1_CONDITIONAL_CLOSURE_v1.md)). It is merged (pull request 454). WP4-A (the unified foundation) is [approved with amendments](docs/final-roadmap/ANDEEL_R3_WP4A_CONTRACT_AUTHORIZATION_PO_DECISION_2026-12-31.md) and built. Its paid forgetting check [stopped at an unintended deletion](docs/final-roadmap/ANDEEL_R3_WP4A_FORGETTING_STOP_REPORT_v1.md), and [stopped again](docs/final-roadmap/ANDEEL_R3_WP4A_FORGETTING_SECOND_STOP_REPORT_v1.md) with a second judgement added; the last approved try failed too, so an unintended forgetting stays open and blocks release (`QAN-BL-INTEL-52` p). The real cognitive conversation ran (14 of 14, synthetic person). WP4-A is [conditionally closed as engineering](docs/final-roadmap/ANDEEL_R3_WP4A_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2026-12-31.md) ([report](docs/final-roadmap/ANDEEL_R3_WP4A_CLOSURE_REPORT_v1.md)): cognitive acceptance NOT PASSED, production NOT AUTHORIZED. It is merged (pull request 455, `aa94f8a8`). Its three real calls did not use Reply / Read / Reflect (`QAN-BL-INTEL-53`), so they prove nothing about ANDEEL's intelligence. Open: the call buttons that stopped answering once on the iPhone (`QAN-BL-VOICE-24`, blocks release, cause unknown), the speech provider's capacity (`QAN-BL-CAP-01`), Replay playback on both phones (WP6, WP7). WP3 (conversations and continuity) is accepted conditionally as engineering and [merged](docs/final-roadmap/ANDEEL_R3_WP3_MERGE_WP2_INTEGRATION_AND_WP4B_AUTHORIZATION_PO_DECISION_2026-12-31.md) (pull request 456, `4ccc0330`), with two named checks not passed ([record](docs/final-roadmap/ANDEEL_R3_WP3_CONVERSATIONS_AND_CONTINUITY_RECORD_v1.md)). WP2 (COSMOS at any size) is [conditionally accepted as engineering and merged](docs/final-roadmap/ANDEEL_R3_WP2_FINAL_MERGE_AND_WP4B_EXECUTION_PO_DECISION_2027-01-01.md) (pull request 457, `622556be`): shown up to 5,000 topics on HONOR, the live call passed on the iPhone simulator, 14 iPhone cases not tested, the final integrated acceptance pending ([record](docs/final-roadmap/ANDEEL_R3_WP2_CLOSURE_REPORT_v1.md)). WP4-B (intelligence and the cost of long conversations) is **accepted conditionally as engineering** ([decision](docs/final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md), [final report](docs/final-roadmap/ANDEEL_R3_WP4B_FINAL_REPORT_AND_CLOSURE_RECOMMENDATION_v1.md)); it is not merged, and the merge waits for its own approval. Formal cognitive acceptance is NOT MET and belongs to R4. Its architecture is the base of all Worlds once it is merged ([Roadmap §4.1](QANDEEL_PRODUCT_ROADMAP.md)). COSMOS is completed, not redesigned. WP5 (reminders, `0340` and `0341`) is **accepted conditionally as engineering** ([decision](docs/final-roadmap/ANDEEL_R3_WP5_CONDITIONAL_ACCEPTANCE_AND_WP6_AUTHORIZATION_PO_DECISION_2027-01-01.md), [record](docs/final-roadmap/ANDEEL_R3_WP5_REMINDERS_RECORD_v1.md)), joined with WP4-B locally, not pushed. WP6 (Replay and recordings) is running locally.
  WP5 (reminders) and WP6 (Replay parts and recordings) are [accepted conditionally as engineering](docs/final-roadmap/ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md), local, and join in [one pull request](docs/final-roadmap/ANDEEL_R3_WP5_WP6_FINAL_ACCEPTANCE_AND_COMBINED_PR_PO_DECISION_2027-01-01.md) after WP4-B; their scope is [frozen](docs/final-roadmap/ANDEEL_R3_WP5_WP6_PROTECTION_LIMITS_AND_INTEGRATION_PO_DECISION_2027-01-01.md). The same decision binds Shared Replay to one informed consent and closes Replay for Introductions for good.
  The comprehensive engineering review E1 comes after R11 and before R12 ([decision](docs/final-roadmap/ANDEEL_R3_DIRECTION_AND_E1_POSTPONEMENT_PO_DECISION_2026-12-30.md)).
- **None of the five core capabilities is accepted yet** ([matrix](QANDEEL_PRODUCT_ROADMAP.md) §8). Matching has no judgement of fit so far.
- **Open obligations:** 125, of which 61 block launch.

---

## 2. What a person can and cannot do

154 functions and moments were checked against the approved scope. *Complete* means integrated in the code, not yet accepted in the
final product. *Gated* means built, but switched off or not qualified for real use.

| Area | Complete | Gated | Partial | Missing | Completed in |
|---|---|---|---|---|---|
| First use and account | 9 | 0 | 2 | 3 | R11 for the brand opening |
| Personal conversation and the Map | 15 | 0 | 1 | 4 | R3, R4 |
| Voice notes and calls | 0 | 13 | 0 | 1 | R3, R4, R5, R10 |
| Settings, privacy and account | 13 | 0 | 4 | 1 | R7, R11 |
| Notifications and Activity | 13 | 1 | 1 | 0 | R3, R6, R11 |
| Plans, Credits and payment | 0 | 0 | 0 | 6 | R9b |
| Shared World | 0 | 14 | 1 | 3 | R8a, R7 |
| Public World | 3 | 2 | 3 | 4 | R8b, R7 |
| Matching & Introductions | 0 | 9 | 3 | 1 | R8c, R7 |
| Replay | 0 | 6 | 2 | 0 | R3, R4, R8b |
| Waiting, failure, return, accessibility, store | 7 | 0 | 8 | 1 | R4, R6, R11 |
| **All** | **60** | **45** | **25** | **24** | |

8 of these are questions for the Product Owner rather than approved functions. The full list is in the
[final reconciliation](docs/final-roadmap/ANDEEL_FINAL_ROADMAP_AND_PROJECT_RECONCILIATION_v2.md), Annex A.

---

## 3. State by domain

| Domain | State | Primary record |
|---|---|---|
| Foundation, conversation, safety and behaviour runtime | closed and frozen; in use | [foundation](docs/foundation-freeze-v1.md), [integrated runtime](docs/integrated-intelligence-runtime-phase-freeze-v1.md) |
| Personal intelligence (`INTEL-SEMANTIC-REVIEW-01`, Stages 1 to 7) | development closed and merged. **Formal acceptance NOT MET.** A better conversation than before was not conclusively shown. Accepted through R4 | [records](docs/e2e/intel-semantic-review-01/) |
| One Living Knowledge (Reply, Read, Reflect) | the official architecture, on `main`. The app uses it only when the consent text, the person's consent and the settings are installed; otherwise the older path still answers (`QAN-BL-INTEL-53`, R3) | same |
| Protection and memory control (`0316` to `0324`) | engineering closed with documented exceptions, merged by pull request 445. **Formal acceptance NOT MET.** `QAN-BL-INTEL-47`, `-52` and `-22` stay open | [record](docs/protection-memory-control/ANDEEL_PROTECTION_AND_MEMORY_CONTROL_RECORD_v1.md) |
| Living Analysis Map and COSMOS | merged and in use. Long histories, crowded names and growth during a call are open (Roadmap §5) | [Map runtime](docs/living-analysis-map-runtime-v1.md) |
| Voice notes, ANDEEL's voice, live calls | merged on Android and iOS behind closed gates. Speed, crash recovery and capacity are open | [voice contract](docs/voice-runtime-v1.md), S8B records in [`docs/e2e/`](docs/e2e/) |
| Replay | Personal Replay, original audio, on-device video, save, share and publish are merged. Leaving out a part and joining parts are not built. Publishing is not proven with real accounts | [Replay runtime](docs/replay-runtime-v1.md) |
| Shared World | product merged. Social understanding was accepted earlier as a known risk; that acceptance no longer stands, and R8a must qualify it | [Shared runtime](docs/shared-world-lifecycle-conversation-runtime-v1.md) |
| Public World | product merged. Lenses, reactions, voice replies and reporting are missing | [database README](database/README.md) |
| Matching & Introductions | product merged behind gates. Understanding readiness must come before real matching | [Matching runtime](docs/matching-introduction-runtime-v1.md) |
| Notifications and Activity | merged. Real delivery on both platforms is not proven | [P3 closure](docs/qandeel-p3-notification-activity-final-realization-canonical-closure.md) |
| Identity | names, code and database are ANDEEL. The logo, icon and opening still carry the former art | [brand record](docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md) |
| Plans, Credits, payment | only a usage and cost ledger exists | Project Map §5 |
| Production | not hosted. No chosen host, production email, backup proof or signed store build | R6, R11 |

---

## 4. Checks on `main` (`491785e4`, the last merge that changed code)

| Check | Result |
|---|---|
| API CI | **passed** (run 52527151616) |
| Mobile CI | **failed** (run 52527151754): the iOS build never received a machine; the Android parts passed |
| iPhone live-call gate | **failed** (run 52527151624): `ITG-03`, a second connection loss for silence; seven later cases were not reached. Found on 2026-12-29: the app stops sending the microphone when the first understanding reaches the map, and the overloaded test machine lengthens it (`QAN-BL-VOICE-24`, R3) |
| iPhone World gate | **not complete** (run 52527151818): iPhone 17 passed in Arabic and English; the iPhone SE / 16e job was cancelled, so its cases are NOT TESTED |

Pull request 445 was merged with **documented exceptions for engineering integration only**. Its iPhone live-call gate failed on two
cases (`ITG-T9`, `UT-1`) and its World gate did not complete, although no case in it failed. They are not passes, and those cases are
mandatory in R4. Since 2026-12-30 **`main` requires the check `merge-gate`**; every earlier protection stays. The Product Owner's rules for it:

- No general exception. A failed check is passed over only with the Product Owner's explicit approval for that pull request.
- If `main` moved after the tests, the content to be merged is no longer the tested one: bring the branch up to date and let the checks run before merging. GitHub does not enforce this by itself.
- Any change of `merge-gate` or of the protection rules needs its own approval.

**Newer runs on `af4412b0` (2026-12-30), the same product code:** API CI and Mobile CI passed; the live-call gate passed every case; the World gate failed one case and left five NOT TESTED (`QAN-BL-NAV-07`, `QAN-BL-CI-04`).

---

## 5. Before real people

- **Before any real personal data:** `QAN-BL-INTEL-47`, `-52` and `-22`; an approved and installed consent text; providers qualified
  for personal data (R5).
- **Before launch:** every item marked as a release blocker in the Backlog, and the Product Owner's decision in R12.
- **Gates stay closed.** Hosting, activation, paid tests and spending each need their own authorization.

---

## 6. Reading order

1. This file. 2. The [Project Map](QANDEEL_PROJECT_MAP.md). 3. The [Roadmap](QANDEEL_PRODUCT_ROADMAP.md). 4. In the
[Backlog](docs/qandeel-canonical-backlog-v1.md): the rules, the index and the entries of your step. 5. The records they name. Coding
agents also follow [`AGENTS.md`](AGENTS.md).
