# ANDEEL — Final Product Roadmap

**Status:** the one approved plan to launch. **Authority:** the
[Product Owner's decision of 2026-12-29](docs/final-roadmap/ANDEEL_FINAL_ROADMAP_PO_DECISIONS_2026-12-29.md), which wins over
this summary. It replaces the earlier roadmap, kept in the
[archive](docs/archive/2026-12-reconciliation/PRODUCT_ROADMAP_UNTIL_2026-12-29.md).

This file holds the plan, order and dependencies only. The actual state is in
[Current State](QANDEEL_CURRENT_STATE.md), obligations are in the [Backlog](docs/qandeel-canonical-backlog-v1.md), and
approved later improvements are in the [Future Improvements log](docs/future-improvements/QANDEEL_FUTURE_IMPROVEMENTS.docx).

---

## 1. What launch means

The **whole approved scope** is complete before launch: Personal, Shared World, Public World, Matching & Introductions, voice
notes, calls, Replay with saving, sharing and publishing, notifications, settings, privacy, plans, Credits and payment, the
brand, and every other approved function or journey, listed or not. A staged launch without some of them is rejected.

A function is complete only when it is **integrated, activated and qualified for real use**. Code that is merged but switched
off is not complete. Closed testing and gradual growth in people and capacity are allowed.

Complete does not mean perfect: no endless intelligence cycles. But a missing or inactive approved function, a material
defect, a gap in privacy, security, data integrity or reliability, and a missing readiness proof are never deferred.

---

## 2. Rules until launch

1. One roadmap. No new branching programme without a proven need, and nothing finished is redone.
2. **A step in this plan is not permission to start it.** Each needs the Product Owner's own authorization.
3. No spending, contract, hosted change, real personal data or production gate without explicit approval.
4. Merged is not activated. NOT MET never becomes PASSED without evidence. A failure is reported as a failure.
5. Earlier evidence is reused while it stays valid; no repeated paid tests without a real need.
6. Related obligations are delivered and proven together (BG-12).
7. Nothing weakens ANDEEL's cognitive freedom, the one unified architecture, its economy, or Replay.
8. Approved Product decisions change only by an explicit decision. Unknown things stay unknown until decided.
9. **Practical value** (2026-12-27, standing): a task is proposed only if it gives users a real improvement, solves a real
   problem, protects people, improves reliability, cuts a meaningful cost, or is needed to finish or release ANDEEL.
10. No estimates in days or hours. Sizes are *limited*, *medium*, *long*, *very long*, plus *external dependencies*.

---

## 3. The steps

### R1 — Project Control Reset

- **Size:** limited to medium
- **Scope:** the Future Improvements log, reclassification, one set of documents, this roadmap, the true state of PR 445, old and repeated work.
- **Can start when:** authorized 2026-12-29.
- **Complete when:** the documents are reorganised and checked, and the Product Owner has decided the remaining questions.
- **Backlog items:** none.

### R2 — CI & Engineering Efficiency

- **Size:** medium
- **Scope:** reuse evidence on identical content, remove repeated cycles, split long paths safely, fix test-data leakage, tell a product failure from an environment failure, choose tests by impact with a fallback to the full set, repair old or disconnected tests, accept real-device evidence for equivalent cases. Full verification before release stays.
- **Can start when:** its own [execution contract](docs/final-roadmap/ANDEEL_R2_CI_ENGINEERING_EFFICIENCY_EXECUTION_CONTRACT_v1.md) is approved.
- **Complete when:** the contract's criteria are met, with no check weakened and no unrun test counted as passed.
- **Backlog items (8).** Release blockers: `CI-04`, `CI-12`. Others: `CI-02`, `CI-03`, `CI-05`, `CI-08`, `CI-18`, `CI-19`.

### R3 — Functional Corrections & Core Readiness

- **Size:** long
- **Scope:** the remaining core functions; integrity of knowledge, correction and forgetting; ambiguous approvals that could delete by mistake; correct activation of the approved architecture (§4); defects people feel; the core Map problems (§5); the obligations restored from Future Improvements.
- **Can start when:** authorized. It is best run after the parts of R2 that make its results trustworthy.
- **Complete when:** every item below is closed on evidence, and the running app is proven to use the one approved path.
- **Backlog items (26).** Release blockers: `MOB-01`, `INTEL-22`, `INTEL-47`, `INTEL-52`, `INTEL-53`. Others: `OPEN-06`, `OPEN-08`, `OPEN-09`, `OPEN-19`, `NAV-01`, `VIS-01`, `CTX-01`, `NOTIF-03`, `VOICE-03`, `MOB-02`, `NAV-04`, `VIS-04`, `AI-10`, `VIS-06`, `MOB-07`, `INTEL-38`, `INTEL-42`, `INTEL-44`, `INTEL-46`, `INTEL-54`, `REPLAY-SEL-01`.

### R4 — Final Integrated Real Experience

- **Size:** long; depends on what the experience shows
- **Scope:** the complete Personal ANDEEL on Android and iPhone: conversation, intelligence, preferences, knowledge, Map, initiative, voice, calls, Replay, settings and personal functions. Synthetic or authorized data first.
- **Can start when:** R3 is complete. Real personal data also needs `INTEL-47`, `INTEL-52`, `INTEL-22` and the R5 consent and provider conditions.
- **Complete when:** the Product Owner accepts the Personal experience. This is not the acceptance of all ANDEEL.
- **Backlog items (19).** Release blockers: `LAUNCH-04`, `INTEL-07`, `MOT-05`, `INTEL-32`, `INTEL-45`. Others: `NOTIF-02`, `RSP-03`, `AI-04`, `VOICE-04`, `VOICE-08`, `VIS-02`, `MOB-06`, `NAV-05`, `VIS-05`, `VOICE-12`, `VOICE-13`, `VOICE-20`, `VOICE-21`, `INTEL-50`.

### R5 — Legal, Consent, Safety & Providers

- **Size:** medium, with external dependencies
- **Scope:** policies, consents, provider terms and qualification, safety and legal requirements for serving real people.
- **Can start when:** preparation may start now; it is the longest wait on others.
- **Complete when:** every text is approved and installed, and each provider is qualified for real personal data.
- **Backlog items (7).** Release blockers: `AI-01`, `LEGAL-01`, `LEGAL-02`, `SAFE-02`, `PRIV-08`. Others: `VOICE-02`, `BRAND-01`.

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
- **Backlog items (7).** Release blockers: `PRIV-05`, `PROD-09`, `SAFE-01`, `PRIV-07`. Others: `PRIV-01`, `NOTIF-04`, `INTEL-02`.

### R8a — Shared World Completion

- **Size:** long
- **Scope:** Shared World in full: social understanding, shared knowledge, privacy, attribution, functions and journeys, with the restored obligations. Earlier attribution results are neither current measurements nor proof.
- **Can start when:** R4 is accepted.
- **Complete when:** the current model and architecture are measured, and every approved Shared function is active and qualified.
- **Backlog items (11).** Release blockers: `ACCT-01`, `NAV-03`, `SHARED-01`. Others: `CW-05`, `CW-06`, `CW-07`, `AI-08`, `CW-08`, `CW-09`, `CW-10`, `ACCT-04`.

### R8b — Public World & Replay Publishing Completion

- **Size:** very long
- **Scope:** Public World in full: publishing, discussion, topics and how they grow, managing, withdrawing and deleting content, and Replay publishing under §6.
- **Can start when:** R4 is accepted; safety and reporting parts of R7 are ready.
- **Complete when:** every approved Public function is active and qualified, and the Replay gate in §6 passes.
- **Backlog items (11).** Release blockers: `PUB-REV-01`, `REPLAY-S9-01`, `PUB-ERASE-01`. Others: `CW-04`, `IP-01`, `BRAND-04`, `PUB-LENS-01`, `PUB-VOICE-01`, `NAV-06`, `NOTIF-06`, `PUB-LANG-01`.

### R8c — Matching & Introductions Completion

- **Size:** long
- **Scope:** Matching and Introductions in full: enough understanding, readiness, fit, consent, privacy and the whole journey.
- **Can start when:** R4 is accepted. `MATCH-04` and R5's consent texts come first.
- **Complete when:** the whole service is active and qualified. ANDEEL does not launch without it.
- **Backlog items (5).** Release blockers: `MATCH-03`, `MATCH-04`. Others: `LAUNCH-05`, `PROD-10`, `MATCH-08`.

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
- **Scope:** capacity, speed and stability on production infrastructure, by an ascending plan. **The target of 1,000 simultaneous calls stands** (GCR-01, Project Map §5). An economical capacity mechanism and operating limits are proposed before any large paid test.
- **Can start when:** R6 is running; provider capacity requests may start now.
- **Complete when:** the approved tier is proven with real providers, not with stand-ins alone.
- **Backlog items (4).** Release blockers: `VOICE-07`, `CAP-01`. Others: `PROD-05`, `INTEL-51`.

### R11 — Brand, Complete Product Experience & Store Readiness

- **Size:** medium to long, with external dependencies
- **Scope:** logo, icons, the Lantern opening, settings, notifications, journeys, texts and translations, signed Android and iOS builds, store requirements, installing and updating.
- **Can start when:** design and store accounts may start now; final review follows R8.
- **Complete when:** signed builds install, update and meet store rules, with the final identity.
- **Backlog items (9).** Release blockers: `SEC-01`, `LANTERN-01`, `NOTIF-05`, `LAUNCH-07`, `STORE-01`. Others: `BRAND-03`, `OPS-01`, `OPS-02`, `A11Y-02`.

### R12 — Final Integrated Product Acceptance & Launch

- **Size:** long
- **Scope:** all Worlds and functions together, every approved journey, protection, privacy, stability, economy and payment, the final build on real phones, a suitable closed test, proof that nothing accepted has regressed, and every release blocker.
- **Can start when:** R2 to R11 are complete.
- **Complete when:** the Product Owner explicitly decides to launch. Closing the engineering work never launches it.
- **Backlog items (1).** Release blockers: `ACT-01`. Others: none.

### E1 — Controlled Engineering Cleanup

- **Size:** limited to medium; in parallel
- **Scope:** remove old and duplicate paths once their replacement is proven and nothing uses them. No rewrite.
- **Can start when:** each removal's replacement is proven.
- **Complete when:** the listed paths are gone with no change in behaviour. Anything needed for a function, stability or protection moves to its step.
- **Backlog items (4).** Release blockers: none. Others: `MOB-03`, `INTEL-24`, `INTEL-30`, `ENG-01`.

---

## 4. One Living Knowledge

Reply, Read and Reflect over one Living Knowledge is the official architecture. No Growth Engine, parallel memory or extra
calls are added. `INTEL-SEMANTIC-REVIEW-01` stays closed. **Before R4**, R3 proves that the running app uses this path with
the right consents. An old path, a missing consent text or an unused step that stands in the way is R3 work
(`INTEL-53`); harmless cleanup is E1. `INTEL-45`, and names, preferences, positions, topics, capture and the relationship
between people and topics, are judged by their real effect in R4, not by new paid rounds.

---

## 5. Knowledge World Scalability, Navigation & Live Understanding

Conversation and visible knowledge are ANDEEL's two main experiences. This named scope has **one owner at each moment**: R3
builds and corrects, R4 accepts on real phones, R10 proves it under load.

| Commitment | Accepted when | Items |
|---|---|---|
| Usable with a long history and much knowledge | a synthetic world of long history stays readable and navigable on both phones | `VIS-01`, `INTEL-51`, `INTEL-54` |
| Clear topics, names and relations | the Product Owner reads topics, names and links on real phones and accepts them | `VIS-06`, `INTEL-07`, `INTEL-54` |
| Reaching details and knowledge | from any visible topic, its detail and source are reachable and the way back is kept | `NAV-05`, `VIS-04`, `VIS-06` |
| Growing during conversation and calls | new understanding appears in the right place while talking, without waiting for the end | `MOT-05`, `INTEL-46` |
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
part and joining separate parts (`REPLAY-SEL-01`, R3).

**Gate.** None of these may regress: original voices, visual analysis and historical topic names; video quality and sync;
save, share and publish; viewing a published video and withdrawing it; account erasure; privacy and permissions; live-call
priority. A regression blocks R8b and R12 until it is fixed or the Product Owner decides explicitly.

---

## 7. Order and parallel work

- **Product stream:** R1 → R3 → R4 → R8a, R8b and R8c → R12.
- **Engineering stream:** R2, R5, R6, R7, R9a, R9b, R10, R11, by real dependencies.

| Step | Needs first | May be prepared early |
|---|---|---|
| R3 | R1; the trust repairs of R2 are strongly preferred | — |
| R4 | R3 | synthetic lives and device plan |
| R7 | the Worlds it covers | policy choices with R5 |
| R8a, R8b, R8c | R4; for real people also R5, R6, R7 | journeys and copy |
| R9b | R9a | store billing accounts |
| R10 | R6; ends after R8 | provider capacity requests |
| R11 | ends after R8 and R9b | logo, Lantern, store accounts |
| R12 | everything | closed-test plan |

**Limits on parallel work.** Two streams never change the same code in conflict. One stream at a time holds the next
migration number, now `0325`. One stream at a time edits the governing documents. Any two of R8a, R8b and R8c run together
only if their contracts show separate files.
