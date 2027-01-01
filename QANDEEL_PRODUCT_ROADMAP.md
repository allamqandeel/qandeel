# ANDEEL — Final Product Roadmap

**Status:** the one approved plan to launch. **Authority:** the
Product Owner's [decision](docs/final-roadmap/ANDEEL_FINAL_ROADMAP_PO_DECISIONS_2026-12-29.md) and
[final approval](docs/final-roadmap/ANDEEL_R1_FINAL_APPROVAL_PO_DECISIONS_2026-12-29.md) of 2026-12-29, with the
[five core capabilities](docs/final-roadmap/ANDEEL_FIVE_CORE_CAPABILITIES_PO_DECISION_2026-12-29.md), which win over this summary. It replaces the earlier roadmap, kept in the
[archive](docs/archive/2026-12-reconciliation/PRODUCT_ROADMAP_UNTIL_2026-12-29.md).

This file holds the plan, order and dependencies only. The actual state is in
[Current State](QANDEEL_CURRENT_STATE.md), obligations are in the [Backlog](docs/qandeel-canonical-backlog-v1.md), and
approved later improvements are in the [Future Improvements log](docs/future-improvements/QANDEEL_FUTURE_IMPROVEMENTS.docx).

---

## 1. What launch means

**ANDEEL is not a chatbot.** Writing, voice notes and calls are ways to reach its intelligence. The product is **five core
capabilities**: Personal Understanding & Personality Analysis, Shared World, Public World, Matching & Introductions, and Replay.
All five must be complete, active, tested and accepted by the Product Owner before launch. Their matrix is in §8.

The **whole approved scope** is complete before launch: Personal, Shared World, Public World, Matching & Introductions, voice
notes, calls, Replay with saving, sharing and publishing, notifications, settings, privacy, plans, Credits and payment, the
brand, and every other approved function or journey, listed or not. A staged launch without some of them is rejected.

A function is complete only when it is **integrated, activated and qualified for real use**. Code that is merged but switched
off is not complete. Closed testing and gradual growth in people and capacity are allowed.

Complete does not mean perfect: no endless intelligence cycles. But a missing or inactive approved function, a material
defect, a gap in privacy, security, data integrity or reliability, and a missing readiness proof are never deferred.

**Scope decisions (2026-12-29).**

| In the first release | Not in it |
|---|---|
| a reminder at an exact time (`NOTIF-03`), stopping a reply (`CONV-01`), a Shared World timeline (`CW-07`), maintenance and update messages (`OPS-01`) | calls between people: a **future extension**, held by possible legal and regulatory requirements in Egypt, not a missing function (`LEGAL-03` examines the rules) |
| text and voice notes in a Shared World, ANDEEL's part in it, and personal calls with ANDEEL | a choice of voices: ANDEEL has one voice, Google Gemini **Cruz** |
| Public World for registered members | browsing Public World without an account |
| ANDEEL remembers the person and continues naturally after an absence, a core ability | a screen for returning, and a screen for naming a talk's subject or goal |

---

## 2. Rules until launch

1. One roadmap. No new branching programme without a proven need, and nothing finished is redone.
2. **A step in this plan is not permission to start it.** Each needs the Product Owner's own authorization.
3. No spending, contract, hosted change, real personal data or production gate without explicit approval.
4. Merged is not activated. NOT MET never becomes PASSED without evidence. A failure is reported as a failure, and a core
   capability or function that fails its purpose is corrected before launch, never moved to Future Improvements.
5. Earlier evidence is reused while it stays valid; no repeated paid tests without a real need.
6. Related obligations are delivered and proven together (BG-12).
7. Nothing weakens ANDEEL's cognitive freedom, the one unified architecture, its economy, or Replay.
8. Approved Product decisions change only by an explicit decision. Unknown things stay unknown until decided.
9. **Practical value** (2026-12-27, standing): a task is proposed only if it gives users a real improvement, solves a real
   problem, protects people, improves reliability, cuts a meaningful cost, or is needed to finish or release ANDEEL.
10. No estimates in days or hours. Sizes are *limited*, *medium*, *long*, *very long*, plus *external dependencies*.

---

## 3. The steps

### R1 — Project Control Reset — CLOSED

Closed locally on 2026-12-29 with the Product Owner's approval; it reaches `main` when its pull request is approved and merged.
[Closure record](docs/final-roadmap/ANDEEL_R1_CLOSURE_RECORD_v1.md).

### R2 — CI & Engineering Efficiency — CLOSED

**ENGINEERING CLOSED — DELIVERED, INTEGRATED & MEASURED** on 2026-12-30 by the Product Owner. Not a claim that every test passed: its
criterion 8, both iPhone gates on the final version, is NOT MET and continues in `CI-04` (R3).
[Closure record](docs/final-roadmap/ANDEEL_R2_CLOSURE_RECORD_v1.md).

### Decision — COSMOS is completed, not redesigned

The Product Owner [decided](docs/final-roadmap/ANDEEL_R3_DIRECTION_AND_E1_POSTPONEMENT_PO_DECISION_2026-12-30.md) on 2026-12-30 to go straight to R3. The Map keeps its cosmic identity, its five zoom
levels, the Timeline, the history of knowledge, its link with Replay and the one unified architecture; R3 completes it by its original vision.
This replaces the Knowledge World Vision Review as the step before R3. Its [reference](docs/final-roadmap/ANDEEL_KNOWLEDGE_WORLD_VISION_REVIEW_REFERENCE_v1.md)
stays a description of the code.

### R3 — Functional Corrections & COSMOS Completion

- **Size:** long
- **Scope:** the remaining core functions; integrity of knowledge, correction and forgetting; ambiguous approvals that could delete by mistake; correct activation of the approved architecture (§4); defects people feel; the core Map problems (§5) and the completion of COSMOS; how conversations open; the obligations restored from Future Improvements.
- **State:** the [contract V2](docs/final-roadmap/ANDEEL_R3_EXECUTION_CONTRACT_v2.md) is [approved](docs/final-roadmap/ANDEEL_R3_V2_APPROVAL_AND_WP1_AUTHORIZATION_PO_DECISION_2026-12-30.md) and WP1 is [accepted conditionally](docs/final-roadmap/ANDEEL_R3_WP1_CONDITIONAL_CLOSURE_v1.md) and merged (pull request 454). The scope is [approved with amendments](docs/final-roadmap/ANDEEL_R3_SCOPE_APPROVAL_AND_WP0_AUTHORIZATION_PO_DECISION_2026-12-30.md) and the diagnosis WP0 is [delivered](docs/final-roadmap/ANDEEL_R3_WP0_DIAGNOSTIC_REPORT_v1.md). WP4-A (the unified foundation) is [approved with amendments](docs/final-roadmap/ANDEEL_R3_WP4A_CONTRACT_AUTHORIZATION_PO_DECISION_2026-12-31.md) and [conditionally closed as engineering](docs/final-roadmap/ANDEEL_R3_WP4A_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2026-12-31.md) and merged (pull request 455); an unintended forgetting still blocks release. WP3 is accepted conditionally as engineering and merged (pull request 456) ([record](docs/final-roadmap/ANDEEL_R3_WP3_CONVERSATIONS_AND_CONTINUITY_RECORD_v1.md)). WP2 (COSMOS at any size) is [conditionally accepted as engineering and merged](docs/final-roadmap/ANDEEL_R3_WP2_FINAL_MERGE_AND_WP4B_EXECUTION_PO_DECISION_2027-01-01.md) (pull request 457, `622556be`): shown up to 5,000 topics on HONOR, the live call passed on the iPhone simulator, 14 iPhone cases not tested, the final integrated acceptance pending ([record](docs/final-roadmap/ANDEEL_R3_WP2_CLOSURE_REPORT_v1.md)). WP4-B (with the cost of long conversations, `ECON-02`) is [approved with amendments](docs/final-roadmap/ANDEEL_R3_WP3_MERGE_WP2_INTEGRATION_AND_WP4B_AUTHORIZATION_PO_DECISION_2026-12-31.md) and is accepted conditionally as engineering on 2027-01-01 ([decision](docs/final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md); one paid check, USD 0.3505 of 0.42; formal cognitive acceptance NOT MET, it belongs to R4), and is merged (pull request 458, `8ae8f4f5`) ([final report and recommendation](docs/final-roadmap/ANDEEL_R3_WP4B_FINAL_REPORT_AND_CLOSURE_RECOMMENDATION_v1.md), [contract](docs/final-roadmap/ANDEEL_R3_WP4B_CONTRACT_PROPOSAL_v1.md), [free results](docs/final-roadmap/ANDEEL_R3_WP4B_FREE_RESULTS_AND_PAID_CHECK_RECOMMENDATION_v1.md)). WP5 (reminders, `0340` and `0341`) is **accepted conditionally as engineering** ([decision](docs/final-roadmap/ANDEEL_R3_WP5_CONDITIONAL_ACCEPTANCE_AND_WP6_AUTHORIZATION_PO_DECISION_2027-01-01.md), [record](docs/final-roadmap/ANDEEL_R3_WP5_REMINDERS_RECORD_v1.md)), and so is WP6 (Replay and recordings, `0342`, [record](docs/final-roadmap/ANDEEL_R3_WP6_REPLAY_RECORD_v1.md)); they go to `main` in [one pull request](docs/final-roadmap/ANDEEL_R3_WP5_WP6_FINAL_ACCEPTANCE_AND_COMBINED_PR_PO_DECISION_2027-01-01.md), whose merge needs its own approval. Then WP7. The decision of 2026-12-30 names this step "Functional Corrections & COSMOS Completion"; the title here changes with its first package.
- **Complete when:** every item below is closed on evidence, and the running app is proven to use the one approved path.
- **Backlog items (26).** Release blockers: `CI-04`, `CI-12`, `MOB-01`, `INTEL-22`, `INTEL-47`, `INTEL-52`, `VOICE-24`, `INTEL-55`, `INTEL-53`, `CONV-01`. Others: `VIS-01`, `NOTIF-03`, `VOICE-03`, `MOB-02`, `VIS-04`, `AI-10`, `VIS-06`, `MOB-07`, `INTEL-38`, `INTEL-42`, `INTEL-44`, `INTEL-46`, `CONV-02`, `INTEL-54`, `REPLAY-SEL-01`, `NAV-07`.

### R4 — Final Integrated Real Experience

- **Size:** long; depends on what the experience shows
- **Scope:** the complete Personal ANDEEL on Android and iPhone: conversation, intelligence, preferences, knowledge, Map, initiative, voice, calls, Replay, settings and personal functions. Synthetic or authorized data first.
- **Can start when:** R3 is complete and R4 is re-scoped on its result. **On hold until then:** no full phone experience and no paid evaluation; exact engineering tests that prove a correction or a protection may continue. Real personal data also needs `INTEL-47`, `INTEL-52`, `INTEL-22` and the R5 consent and provider conditions.
- **Complete when:** the Product Owner accepts Personal Understanding & Personality Analysis, and Replay on the phones (§8). This is not the acceptance of all ANDEEL.
- **Backlog items (18).** Release blockers: `LAUNCH-04`, `INTEL-07`, `MOT-05`, `INTEL-32`, `INTEL-45`. Others: `NOTIF-02`, `RSP-03`, `AI-04`, `VOICE-04`, `VOICE-08`, `VIS-02`, `MOB-06`, `NAV-05`, `VIS-05`, `VOICE-12`, `VOICE-13`, `VOICE-21`, `INTEL-50`.

### R5 — Legal, Consent, Safety & Providers

- **Size:** medium, with external dependencies
- **Scope:** policies, consents, provider terms and qualification, safety and legal requirements for serving real people.
- **Can start when:** preparation may start now; it is the longest wait on others.
- **Complete when:** every text is approved and installed, and each provider is qualified for real personal data.
- **Backlog items (8).** Release blockers: `AI-01`, `LEGAL-03`, `LEGAL-01`, `LEGAL-02`, `SAFE-02`, `PRIV-08`. Others: `VOICE-02`, `BRAND-01`.

### R6 — Production Foundation

- **Size:** long, with external dependencies
- **Scope:** hosting, production database, email, keys and secrets, monitoring, backup and restore, file and audio storage, Replay's production infrastructure, all activation conditions.
- **Can start when:** options and costs may be prepared now; nothing is bought or hosted without approval.
- **Complete when:** the production system runs, is monitored, and a restore has been proven.
- **Backlog items (11).** Release blockers: `LAUNCH-01`, `LAUNCH-02`, `LAUNCH-03`, `PROD-06`, `PROD-08`, `PROD-12`, `INTEL-16`, `PROD-16`, `PROD-17`. Others: `PROD-04`, `PROD-14`.

### R7 — Data Rights & User Protection

- **Size:** medium to long
- **Scope:** control of data, deletion, export, reporting, blocking and protection in every World.
- **Can start when:** the World each part touches is stable.
- **Complete when:** each right works across all Worlds, with proof of erasure.
- **Backlog items (8).** Release blockers: `PRIV-05`, `PRIV-09` (deleting a call, sound and words), `PROD-09`, `SAFE-01`, `PRIV-07`. Others: `PRIV-01`, `NOTIF-04`, `INTEL-02`.

### R8a — Shared World Completion

- **Size:** long
- **Scope:** Shared World in full: social understanding, shared knowledge, privacy, attribution, functions and journeys, with the restored obligations. Earlier attribution results are neither current measurements nor proof.
- **Can start when:** R4 is accepted.
- **Complete when:** every approved Shared function is active and qualified, the current model is measured, and the Product Owner accepts the capability (§8).
- **Replay:** one informed consent for each Replay and every declared use ([amendment](docs/canonical-authority/connected-worlds-v2/architecture/ANDEEL_SHARED_REPLAY_UNIFIED_CONSENT_AND_INTRODUCTION_EXCLUSION_CONTROLLED_AMENDMENT_v1.0.md)).
- **Backlog items (10).** Release blockers: `ACCT-01`, `NAV-03`, `SHARED-02`, `SHARED-01`. Others: `CW-05`, `CW-07`, `AI-08`, `CW-09`, `CW-10`, `ACCT-04`.

### R8b — Public World & Replay Publishing Completion

- **Size:** very long
- **Scope:** Public World in full: publishing, discussion, topics and how they grow, managing, withdrawing and deleting content, and Replay publishing under §6.
- **Can start when:** R4 is accepted; safety and reporting parts of R7 are ready.
- **Complete when:** every approved Public function is active and qualified, the Replay gate in §6 passes, and the Product Owner accepts the capability (§8).
- **Backlog items (12).** Release blockers: `PUB-REV-01`, `REPLAY-S9-01`, `REPLAY-SEL-02` (sharing chosen parts), `PUB-ERASE-01`, `PUB-EXP-01`. Others: `CW-04`, `BRAND-04`, `PUB-LENS-01`, `PUB-VOICE-01`, `NAV-06`, `NOTIF-06`, `PUB-LANG-01`.

### R8c — Matching & Introductions Completion

- **Size:** long
- **Scope:** Matching and Introductions in full: enough understanding, readiness, fit, consent, privacy and the whole journey.
- **Can start when:** R4 is accepted. `MATCH-04` and R5's consent texts come first.
- **Complete when:** the whole service is active and qualified, matching itself is proven good and not only its journey, and the Product Owner accepts the capability (§8). ANDEEL does not launch without it.
- **Backlog items (7).** Release blockers: `MATCH-03`, `MATCH-04`, `MATCH-09`, `MATCH-08`, `REPLAY-INTRO-01`. Others: `LAUNCH-05`, `PROD-10`.
- **Replay:** none in an Introduction and none of its material later; permanent.

### R9a — AI Economy & Cost Audit

- **Size:** medium
- **Scope:** the real cost of ANDEEL on the present architecture: intelligence, voice, calls, knowledge, Replay, production infrastructure. Keep caching and reuse.
- **Can start when:** the measured paths are stable after R4; hosted costs need R6.
- **Complete when:** cost per person, minute and job is known with its evidence.
- **Backlog items (1).** Release blockers: `ECON-02`. Others: none.

### R9b — Plans, Credits & Payment

- **Size:** long, with external dependencies
- **Scope:** plans, subscriptions, Credits, payment, entitlement, restore and consumption, under [Project Map](QANDEEL_PROJECT_MAP.md) §5.
- **Can start when:** R9a is complete. No price is set before the real cost is known.
- **Complete when:** a person can buy, use, run out, restore and be charged correctly.
- **Backlog items (2).** Release blockers: `INTEL-08`, `ECON-01`. Others: none.

### R10 — Capacity, Performance & Reliability

- **Size:** long, with external dependencies
- **Scope:** capacity, speed and stability on production infrastructure, by an ascending plan. **The target of 1,000 simultaneous calls stands** (GCR-01, Project Map §5). An economical capacity mechanism and operating limits are proposed before any large paid test. The limit of 100 parts in a Replay is measured and set here ([decision](docs/final-roadmap/ANDEEL_R3_WP5_WP6_PROTECTION_LIMITS_AND_INTEGRATION_PO_DECISION_2027-01-01.md)).
- **Can start when:** R6 is running; provider capacity requests may start now.
- **Complete when:** the approved tier is proven with real providers, not with stand-ins alone.
- **Backlog items (4).** Release blockers: `VOICE-07`, `CAP-01`. Others: `PROD-05`, `INTEL-51`.

### R11 — Brand, Complete Product Experience & Store Readiness

- **Size:** medium to long, with external dependencies
- **Scope:** logo, icons, the Lantern opening, settings, notifications, journeys, texts and translations, **the final UI/UX and visual design review of the whole app, screen by screen with the Product Owner** ([decision](docs/final-roadmap/ANDEEL_FINAL_DESIGN_REVIEW_PO_DECISION_2026-12-29.md)), signed Android and iOS builds, store requirements, installing and updating.
- **Can start when:** store accounts and the logo may be prepared now. The design review starts when every function is stable, after R8 and R9b; no design work starts before.
- **Complete when:** every screen's design is approved, built and checked on Android and iOS with nothing regressed, and signed builds install, update and meet store rules, with the final identity.
- **Backlog items (10).** Release blockers: `SEC-01`, `LANTERN-01`, `NOTIF-05`, `LAUNCH-07`, `DESIGN-01`, `STORE-01`. Others: `BRAND-03`, `OPS-01`, `OPS-02`, `A11Y-02`.

### R12 — Final Integrated Product Acceptance & Launch

- **Size:** long
- **Scope:** all Worlds and functions together, every approved journey, protection, privacy, stability, economy and payment, the final build on real phones, a suitable closed test, proof that nothing accepted has regressed, and every release blocker.
- **Can start when:** R3 to R11 and then E1 are complete.
- **Complete when:** all five capabilities are accepted and proven together (§8), the final design is approved and in the build, and the Product Owner explicitly decides to launch. Closing the engineering work never launches it.
- **Backlog items (1).** Release blockers: `ACT-01`. Others: none.

### E1 — Controlled Engineering Cleanup

- **Size:** limited to medium
- **Scope:** the comprehensive engineering review, and removal of old and duplicate paths once their replacement is proven and nothing uses them. No rewrite.
- **Can start when:** R11 is complete; it ends before R12 ([decision of 2026-12-30](docs/final-roadmap/ANDEEL_R3_DIRECTION_AND_E1_POSTPONEMENT_PO_DECISION_2026-12-30.md)). There is no earlier engineering review as a separate stop, and it does not run in parallel. A material engineering, architectural or security problem found before then is corrected inside the step where it appears.
- **Complete when:** the listed paths are gone with no change in behaviour. Anything needed for a function, stability or protection moves to its step.
- **Backlog items (7).** Release blockers: none. Others: `MOB-03`, `INTEL-24`, `INTEL-30`, `ENG-01`, `CI-10`, `CI-18`, `CI-20`.

---

## 4. One Living Knowledge

Reply, Read and Reflect over one Living Knowledge is the official architecture. No Growth Engine, parallel memory or extra
calls are added. `INTEL-SEMANTIC-REVIEW-01` stays closed. **Before R4**, R3 proves that the running app uses this path with
the right consents. An old path, a missing consent text or an unused step that stands in the way is R3 work
(`INTEL-53`); harmless cleanup is E1. `INTEL-45`, and names, preferences, positions, topics, capture and the relationship
between people and topics, are judged by their real effect in R4, not by new paid rounds.

### 4.1 Unified Intelligence & COSMOS Across All Worlds — binding before launch

[Product Owner decision of 2027-01-01](docs/final-roadmap/ANDEEL_R3_WP4B_CONDITIONAL_CLOSURE_AND_INTEGRATION_PO_DECISION_2027-01-01.md) §8. It governs the steps below; it starts none of them.

| World | Step | What the step must prove |
|---|---|---|
| Personal | R3, R4 | the person, their character, goals and changing life are understood, and the World shows it |
| Shared | R8a | social understanding, each person and view told apart, shared knowledge that is found again, grows and shows on the map |
| Public | R8b | ideas, experiences and discussions understood, meaning between topics, discovery by meaning, a World that grows past 400 topics in one region; order never rests on popularity or views |
| Matching & Introductions | R8c | real fit from the newest understanding, with reasons, and no judgement when too little is known |

- One shared COSMOS engine; how it behaves and looks follows each World's purpose. One cognitive architecture, with its own context
  and permissions in each World. No parallel engine without a proven need and a separate approval.
- Personal, shared and public knowledge are never mixed. Private knowledge moves between Worlds only with the approved permission and consent.
- Each step proves that it really uses the newest intelligence. **No World is accepted because its screens and functions work.**

---

## 5. Knowledge World Scalability, Navigation & Live Understanding

Conversation and visible knowledge are ANDEEL's two main experiences. This named scope has **one owner at each moment**: R3
builds and corrects, R4 accepts on real phones, R10 proves it under load.

| Commitment | Accepted when | Items |
|---|---|---|
| Usable with a long history and much knowledge | a synthetic world of long history stays readable and navigable on both phones | `VIS-01`, `INTEL-51`, `INTEL-54` |
| Clear topics, names and relations | the Product Owner reads topics, names and links on real phones and accepts them | `VIS-06`, `INTEL-07`, `INTEL-54` |
| Reaching details and knowledge | from any visible topic, its detail and source are reachable and the way back is kept | `NAV-05`, `VIS-04`, `VIS-06` |
| Growing during conversation and calls | new understanding, and the effect of a correction, appear in the right place while talking, without waiting for the end and without disturbing the call's sound | `MOT-05`, `INTEL-46`, `VOICE-24`, `INTEL-55` |
| Speed of appearing | a spoken turn reaches Live Focus within 2 s at P95 (GCR-01-A), measured on the approved tier | `VIS-05`, `VOICE-07` |
| Stable on real phones | long use on Android and iPhone without a crash, a lost gesture or growing slowness | `MOB-01`, `MOB-06` |
| Replay unharmed | the gate in §6 passes after each change here | `VIS-02`, `REPLAY-S9-01` |

Improvements for *huge* worlds, beyond these criteria, are in the Future Improvements log (010, 021).

---

## 6. Replay obligations and the no-regression gate

From the Product Owner's addendum of 2026-11-30, in force and owned by R8b (`REPLAY-S9-01`, whose archived entry holds every
obligation; wherever older text says "Stage 9", read R8b, R7, R9b or R10 by subject).

**Scope.** Public publishing from every source (Public topics, "Publish from ANDEEL", Replay videos); the CW2-08 Public gates;
integration without rebuilding approved functions; publishing, viewing from another account, withdrawal, cleanup and
permissions; publication in the idea cluster the person chooses, with no public personal page and no path into another
person's Worlds; erasure of all Replay, distribution and publication data with the account; every right in
`REPLAY-DIST-01`; no Replay-only restriction, extra approval or hidden content without a new decision; Replay resources kept
apart from live calls, which have priority; Replay in the one Credit balance; selection as approved, including leaving out a
part and joining separate parts (`REPLAY-SEL-01`, R3), and sharing them safely (`REPLAY-SEL-02`, R8b, before launch). In a Shared World one
informed consent covers every declared use; a newer decision than the addendum ([2027-01-01](docs/final-roadmap/ANDEEL_R3_WP5_WP6_ACCEPTANCE_REPLAY_CONSENT_AND_INTRODUCTION_PO_DECISION_2027-01-01.md)).

**Gate.** None of these may regress: original voices, visual analysis and historical topic names; video quality and sync;
save, share and publish; viewing a published video and withdrawing it; account erasure; privacy and permissions; live-call
priority. A regression blocks R8b and R12 until it is fixed or the Product Owner decides explicitly.

---

## 7. Order and parallel work

- **Product stream:** R1 → R2 → R3 → R4 → R8a, R8b and R8c → R11 → E1 → R12.
- **Engineering stream:** R5, R6, R7, R9a, R9b, R10, R11, by real dependencies.

| Step | Needs first | May be prepared early |
|---|---|---|
| R3 | its contract approved | — |
| R4 | R3, and a new scope on its result | synthetic lives and device plan |
| R7 | the Worlds it covers | policy choices with R5 |
| R8a, R8b, R8c | R4; for real people also R5, R6, R7 | journeys and copy |
| R9b | R9a | store billing accounts |
| R10 | R6; ends after R8 | provider capacity requests |
| R11 | ends after R8 and R9b | logo, Lantern, store accounts |
| E1 | R3 to R11 | — |
| R12 | everything, E1 last | closed-test plan |

**Limits on parallel work.** Two streams never change the same code in conflict. One stream at a time holds the next
migration number, now `0343` (`0326` is R3 WP4-A, `0327` R3 WP3, `0328` R3 WP2, `0329` to `0332` WP4-B, `0340` and `0341` WP5, `0342` WP6). One stream at a time edits the governing documents. Any two of R8a, R8b and R8c run together
only if their contracts show separate files.

---

## 8. The five core capabilities: release acceptance matrix

**The success of all five is a condition of launch.** Each is accepted in its own step, so that a failure is found there and not
in the final test; R12 then proves them together.

| Capability | Primary acceptance | Proof item | Built | Active for people | Acceptance |
|---|---|---|---|---|---|
| **01 — Personal Understanding & Personality Analysis** | R4 | `INTEL-32` | yes, with open corrections in R3 | no: consent text and settings are not installed (`INTEL-53`) | `NOT ACCEPTED` |
| **02 — Shared World** | R8a | `SHARED-02` | largely | no, gated | `NOT ACCEPTED` |
| **03 — Public World** | R8b | `PUB-EXP-01` | partly | no, gated | `NOT ACCEPTED` |
| **04 — Matching & Introductions** | R8c | `MATCH-09` | the journey; **not the judgement of fit** | no, gated | `NOT ACCEPTED` |
| **05 — Replay** | R4 + R8b + production readiness + no regression | `REPLAY-S9-01` | largely | no, gated | `NOT ACCEPTED` |
| **Integrated experience of all five** | R12 | `ACT-01` | — | — | `NOT ACCEPTED` |

**Five levels of evidence**, all required for each capability:

1. **Engineering:** correct, integrated, data intact.
2. **Intelligence:** the quality of understanding, conclusion and behaviour.
3. **Real experience:** natural, varied use on real phones.
4. **Production readiness:** privacy, safety, reliability, speed, capacity and economy in an environment like production.
5. **Product Owner:** an explicit acceptance after reviewing the evidence.

The step accepts levels 1, 2, 3 and 5. Level 4 depends on R5, R6, R7, R9a, R9b and R10; it is completed as they finish and is checked for each
capability before R12 can close. Criteria, scenarios and required results are written into the step's contract **before** the
evaluation, with ordinary, hard, failing, conflicting and too-little-knowledge cases. Valid earlier evidence is reused. No real
personal data before protection, consent and qualification are in place. Perfection is not asked for, and rounds are not endless:
when a capability fails its purpose, find the cause, correct it, verify that correction and show nothing else regressed.

### 01 Personal Understanding & Personality Analysis

- **Value:** ANDEEL knows the person: character, circumstances, relationships, goals, preferences, and how their life develops.
- **Functions:** conversation, voice notes, calls, knowledge, corrections and forgetting, the living analysis screen, initiative.
- **Accepted when:** the understanding is shown to be true, and visible in talk, behaviour and analysis as the relationship grows.
  Extracted topics, stored facts or a beautiful map are not enough.
- **Evidence today:** the engineering is merged. Formal intelligence acceptance is **NOT MET**; the final evaluation answered "not enough
  evidence" twice ([Stage 7 record](docs/e2e/intel-semantic-review-01/ANDEEL_STAGE7_RECORD.md) §28).
- **Remaining:** all of R3, then `INTEL-32` and `INTEL-07`.

### 02 Shared World

- **Value:** ANDEEL helps people understand each other, discuss problems and reach solutions. It is not a group chat with an assistant.
- **Functions:** Worlds, invitations and members, conversation, shared voice notes, ANDEEL's part, shared knowledge, the timeline, Replay.
  Calls between people are a future extension outside this release.
- **Accepted when:** the help is shown to be real, with no side taken, no decision imposed and no private knowledge revealed.
- **Evidence today:** engineering tests of the product. The privacy and social figures come from a former model and prove nothing now.
- **Remaining:** `SHARED-02`, `SHARED-01`, `AI-08`, `CW-07`, `CW-09` and the rest of R8a; the linked duties in R5 and R7.

### 03 Public World

- **Value:** people share experiences and ideas, find those of others and discuss them, with ANDEEL understanding the content.
- **Functions:** publishing from every approved source, the field of topics, lenses, search, discussion, voice, managing and withdrawing, Replay publishing.
- **Accepted when:** the whole journey works among several people, not only publishing or viewing.
- **Evidence today:** engineering tests only. No real accounts and no physical phone.
- **Remaining:** `PUB-EXP-01`, `REPLAY-S9-01`, `PUB-REV-01`, `PUB-LENS-01`, `PUB-VOICE-01` and the rest of R8b; safety and reporting in R7.

### 04 Matching & Introductions

- **Value:** ANDEEL uses its real understanding of people to find who fits whom.
- **Functions:** joining, readiness, the judgement of fit with its reasons, consent on both sides, the introduction and ANDEEL's part in it, disclosure, photos, ending, the step to a Shared World.
- **Accepted when:** it tells fit from no fit reliably, gives reasons that rest on knowledge, holds back when it knows too little, and
  respects readiness, privacy and mutual consent. No success of a relationship is promised.
- **Evidence today:** engineering tests of the journey. **Nothing produces a judgement of fit yet, so its quality is unmeasured.**
- **Remaining:** `MATCH-04`, then `MATCH-03`, `MATCH-08` and `MATCH-09`, and the rest of R8c.

### 05 Replay

- **Value:** an experience can be brought back, watched, heard, understood, kept and shared.
- **Functions:** original audio in time, the analysis and the map as they were, whole or chosen parts, saving, export, sharing, publishing, control of the data.
- **Accepted when:** every part above is proven, and the gate in §6 passes after each later change.
- **Evidence today:** Replay and export were accepted by the Product Owner on the physical iPhone, and their corrections on Android, during RECOVERY-01.
  Leaving out a part, joining parts, and publishing with real accounts are not proven.
- **Remaining:** `REPLAY-SEL-01` (R3), Replay within `INTEL-32` (R4), `REPLAY-S9-01` (R8b), its production infrastructure (R6) and capacity (R10).
